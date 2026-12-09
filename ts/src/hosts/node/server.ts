/**
 * The Node HTTP server for Cloud Run: the shared routes plus /keepalive for the uptime check
 * and /budget for the spending cap.
 */
import { createServer, type Server } from "node:http";
import type { Store } from "../../storage/store.ts";
import { jwksKeys, type KeySource } from "../google/jwks.ts";
import { type AppSettings, createApp, type Extra, route } from "../routes.ts";
import { send, toRequest } from "./adapter.ts";
import { budgetFor, keepAliveRoute, storeFor } from "./google.ts";
import type { NodeSettings } from "./settings.ts";

/** A container has CPU to spare: read_file reads PDFs in larger windows than a Worker. */
export const NODE_PDF_PAGES = 20;

/** Stand-ins for the outside world in tests. */
export interface NodeOverrides extends Partial<Pick<AppSettings, "olat" | "failureDelayMs">> {
  store?: Store;
  keys?: KeySource;
  /** Where /budget logs; stderr, which Cloud Run keeps, by default. */
  log?: (line: string) => void;
}

/** The first answer of ``extras`` that is not null. */
export function firstOf(...extras: (Extra | null)[]): Extra {
  return async (request, app) => {
    for (const extra of extras) {
      const response = (await extra?.(request, app)) ?? null;
      if (response !== null) {
        return response;
      }
    }
    return null;
  };
}

/** An HTTP server for ``settings``, not yet listening. */
export async function createNodeServer(
  settings: NodeSettings,
  overrides: NodeOverrides = {},
): Promise<Server> {
  const { store = storeFor(settings), keys = jwksKeys(), log = toStderr, ...rest } = overrides;
  const app = await createApp({ ...settings, ...rest, store, pdfPages: NODE_PDF_PAGES });
  const extra = firstOf(
    keepAliveRoute(settings.keepaliveServiceAccount, keys),
    budgetFor(settings, keys, log),
  );
  return createServer((req, res) => {
    toRequest(req, settings.baseUrl)
      .then((request) => route(request, app, extra))
      .catch(() => new Response("Internal server error", { status: 500 }))
      .then((response) => send(response, res))
      .catch(() => res.destroy());
  });
}

function toStderr(line: string): void {
  process.stderr.write(`${line}\n`);
}
