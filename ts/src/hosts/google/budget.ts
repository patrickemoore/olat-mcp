/**
 * POST /budget: a hard spending cap, not just an alert.
 *
 * The project's billing budget publishes to Pub/Sub, whose push subscription calls this
 * route. Once the cost reaches the budget, billing is unlinked from the project, which stops
 * every paid service in it (Google's documented pattern for capping costs).
 */
import type { TokenProvider } from "../../storage/firestore.ts";
import type { Extra } from "../routes.ts";
import { refusal } from "./caller.ts";
import type { KeySource } from "./jwks.ts";
import { type Notification, parseNotification } from "./notification.ts";

export interface BudgetOptions {
  /** The service's own URL, which the push subscription names as its tokens' audience. */
  baseUrl: string;
  /** The service account Pub/Sub signs its pushes as. */
  account: string;
  /** The project to unlink from its billing account. */
  project: string;
  keys: KeySource;
  /** Access tokens of the service's own account, which may unlink billing. */
  token: TokenProvider;
  /** Writes one line to the service's log. */
  log: (line: string) => void;
  fetch?: typeof fetch;
}

/** The Cloud Billing API's billing info of ``project``. */
export function billingUrl(project: string): string {
  return `https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`;
}

/** Answers 204 once handled, 400 for garbage, and 500 so Pub/Sub retries a failed unlink. */
export function budgetRoute(opts: BudgetOptions): Extra {
  const caller = { email: opts.account, audience: opts.baseUrl };
  return async (request) => {
    if (new URL(request.url).pathname !== "/budget" || request.method !== "POST") {
      return null;
    }
    const refused = await refusal(request, caller, opts.keys);
    if (refused !== null) {
      return refused;
    }
    const notice = parseNotification(new Uint8Array(await request.arrayBuffer()));
    return notice === null ? empty(400) : enforce(notice, opts);
  };
}

/** Unlink billing if the cost has reached the budget. */
async function enforce(notice: Notification, opts: BudgetOptions): Promise<Response> {
  const { cost, budget, currency } = notice;
  if (cost < budget) {
    return empty(204);
  }
  opts.log(
    `cost ${pyFloat(cost)} ${currency} reached budget ${pyFloat(budget)}: unlinking billing`,
  );
  try {
    await unlinkBilling(opts);
  } catch (error) {
    opts.log(`unlinking billing failed; Pub/Sub will retry: ${(error as Error).message}`);
    return empty(500);
  }
  return empty(204);
}

/** Detach the project from its billing account with the service's own credentials. */
export async function unlinkBilling(opts: BudgetOptions): Promise<void> {
  const fetcher = opts.fetch ?? ((input, init) => fetch(input, init));
  const response = await fetcher(billingUrl(opts.project), {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${await opts.token()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ billingAccountName: "" }),
  });
  if (!response.ok) {
    throw new Error(`Cloud Billing answered HTTP ${response.status}`);
  }
}

/** ``value`` as Python prints a float (5 as 5.0), so log lines read as before. */
function pyFloat(value: number): string {
  return Number.isInteger(value) && Math.abs(value) < 1e16 ? value.toFixed(1) : String(value);
}

function empty(status: number): Response {
  return new Response(null, { status });
}
