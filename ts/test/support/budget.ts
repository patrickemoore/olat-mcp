/** The budget route against a faked metadata server and Cloud Billing API. */
import { budgetRoute } from "../../src/hosts/google/budget.ts";
import type { App } from "../../src/hosts/routes.ts";
import { METADATA_TOKEN_URL, metadataToken } from "../../src/storage/google-token.ts";
import { oidc, testKeys } from "./google.ts";

export const BASE = "https://olat-mcp-abc.a.run.app";
export const BUDGET = "budget@project.iam.gserviceaccount.com";
export const BILLING = "https://cloudbilling.googleapis.com/v1/projects/my-project/billingInfo";
export const APP = {} as App;

/** The metadata server and Cloud Billing API, recording what they were asked. */
export function fakeGoogle(billingStatus = 200) {
  const requests: Request[] = [];
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    if (request.url === METADATA_TOKEN_URL) {
      return Response.json({ access_token: "ya29.token", expires_in: 3599 });
    }
    return Response.json({}, { status: billingStatus });
  };
  return { requests, fetch: fetcher as typeof fetch };
}

export function setup(billingStatus?: number) {
  const google = fakeGoogle(billingStatus);
  const lines: string[] = [];
  const route = budgetRoute({
    baseUrl: BASE,
    account: BUDGET,
    project: "my-project",
    keys: testKeys,
    token: metadataToken(google.fetch),
    log: (line) => lines.push(line),
    fetch: google.fetch,
  });
  return { google, lines, route };
}

/** A Pub/Sub push envelope carrying a budget notification in USD. */
export function push(cost: number, budget = 5.0): string {
  const notice = { costAmount: cost, budgetAmount: budget, currencyCode: "USD" };
  return JSON.stringify({ message: { data: btoa(JSON.stringify(notice)), messageId: "1" } });
}

export const auth = async (overrides = {}) =>
  `Bearer ${await oidc({ email: BUDGET, ...overrides })}`;

export function post(
  body: string,
  authorization?: string,
  method = "POST",
  path = "/budget",
): Request {
  const headers: Record<string, string> = authorization ? { Authorization: authorization } : {};
  return new Request(`${BASE}${path}`, method === "GET" ? { headers } : { method, headers, body });
}
