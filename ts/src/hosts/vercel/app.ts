/**
 * The Vercel Function each student deploys into their own Hobby account.
 *
 * Like the Worker, nothing has to be configured: the Upstash Redis database added with the
 * deploy holds the state, the base URL is the project's production domain, the encryption key
 * is generated on first use and the owner code is claimed with POST /claim.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { olatSession } from "../../server/app.ts";
import { RedisStore } from "../../storage/redis.ts";
import type { Store } from "../../storage/store.ts";
import { send, toRequest } from "../node/adapter.ts";
import { type App, createApp, route } from "../routes.ts";

/** A function has a full vCPU: read_file reads PDFs in larger windows than a Worker. */
export const VERCEL_PDF_PAGES = 10;

export type VercelEnv = Record<string, string | undefined>;
type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

/** Said when the project has no database: the one setup step a student can miss. */
export const NO_DATABASE =
  "No database is connected. In the Vercel project open Storage, add Upstash Redis (free), then redeploy.";

/** The Redis database the Upstash integration put into ``env``. */
export function storeFrom(env: VercelEnv): Store | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new RedisStore(url, token) : null;
}

/** The public origin: a pinned URL, else the production domain, else the request's host. */
export function baseUrlFrom(env: VercelEnv, host: string | undefined): string {
  const pinned = env.OLAT_MCP_BASE_URL?.replace(/\/+$/, "");
  const domain = env.VERCEL_PROJECT_PRODUCTION_URL || host || "localhost";
  return pinned || `https://${domain}`;
}

const apps = new Map<string, Promise<App>>();

/** The app at ``baseUrl`` over ``store``, built once per instance; a failed build is retried. */
export function appFor(env: VercelEnv, store: Store, baseUrl: string): Promise<App> {
  let app = apps.get(baseUrl);
  if (app === undefined) {
    app = createApp({
      baseUrl,
      store,
      sessionKey: env.OLAT_MCP_SESSION_KEY,
      ownerCode: env.OLAT_MCP_OWNER_CODE,
      pdfPages: VERCEL_PDF_PAGES,
    });
    app.catch(() => apps.delete(baseUrl));
    apps.set(baseUrl, app);
  }
  return app;
}

/** The handler that serves every route. */
export function vercelHandler(env: VercelEnv, store = storeFrom(env)): Handler {
  return async (req, res) => {
    const response = await answer(env, store, req).catch(
      () => new Response("Internal server error", { status: 500 }),
    );
    await send(response, res).catch(() => res.destroy());
  };
}

async function answer(env: VercelEnv, store: Store | null, req: IncomingMessage) {
  if (store === null) {
    return new Response(NO_DATABASE, { status: 503 });
  }
  const baseUrl = baseUrlFrom(env, req.headers.host);
  return route(await toRequest(req, baseUrl), await appFor(env, store, baseUrl));
}

/** The handler the 15-minute schedule calls: 204 if the OLAT session is alive, else 503. */
export function keepAliveHandler(env: VercelEnv, store = storeFrom(env)): Handler {
  return async (_req, res) => {
    const app = store === null ? null : await appFor(env, store, baseUrlFrom(env, undefined));
    const alive =
      app !== null &&
      (await olatSession(app.deps)
        .keepAlive()
        .catch(() => false));
    res.writeHead(alive ? 204 : 503).end();
  };
}
