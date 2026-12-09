/** The Node HTTP server for Cloud Run: the shared routes plus /keepalive for the uptime check. */
import { createServer, type Server } from "node:http";
import { olatSession } from "../../server/app.ts";
import { FirestoreStore } from "../../storage/firestore.ts";
import { metadataToken } from "../../storage/google-token.ts";
import { MemoryStore } from "../../storage/memory.ts";
import type { Store } from "../../storage/store.ts";
import { refusal } from "../google/caller.ts";
import { jwksKeys, type KeySource } from "../google/jwks.ts";
import { type App, type AppSettings, createApp, type Extra, route } from "../routes.ts";
import { send, toRequest } from "./adapter.ts";
import type { NodeSettings } from "./settings.ts";

/** A container has CPU to spare: read_file reads PDFs in larger windows than a Worker. */
export const NODE_PDF_PAGES = 20;

/** Stand-ins for the outside world in tests. */
export interface NodeOverrides extends Partial<Pick<AppSettings, "olat" | "failureDelayMs">> {
  store?: Store;
  keys?: KeySource;
}

/** POST /keepalive: 204 once OLAT was touched, 503 when the session is gone. */
export function keepAliveRoute(account: string | undefined, keys: KeySource): Extra {
  return async (request: Request, app: App) => {
    const path = new URL(request.url).pathname;
    if (account === undefined || path !== "/keepalive" || request.method !== "POST") {
      return null;
    }
    const refused = await refusal(request, account, keys);
    if (refused !== null) {
      return refused;
    }
    const alive = await olatSession(app.deps).keepAlive();
    return new Response(null, { status: alive ? 204 : 503 });
  };
}

/** The store for ``settings``: Firestore on Cloud Run, memory otherwise. */
export function storeFor(settings: NodeSettings): Store {
  const project = settings.googleCloudProject;
  return project === undefined
    ? new MemoryStore()
    : new FirestoreStore({ project, token: metadataToken() });
}

/** An HTTP server for ``settings``, not yet listening. */
export async function createNodeServer(
  settings: NodeSettings,
  overrides: NodeOverrides = {},
): Promise<Server> {
  const { store = storeFor(settings), keys = jwksKeys(), ...rest } = overrides;
  const app = await createApp({ ...settings, ...rest, store, pdfPages: NODE_PDF_PAGES });
  const extra = keepAliveRoute(settings.keepaliveServiceAccount, keys);
  return createServer((req, res) => {
    toRequest(req, settings.baseUrl)
      .then((request) => route(request, app, extra))
      .catch(() => new Response("Internal server error", { status: 500 }))
      .then((response) => send(response, res))
      .catch(() => res.destroy());
  });
}
