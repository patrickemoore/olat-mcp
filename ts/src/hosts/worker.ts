/**
 * The Cloudflare Worker each student deploys into their own account.
 *
 * Nothing has to be configured: the KV namespace is provisioned with the deploy, the base
 * URL is the Worker's own origin, the encryption key is generated into KV on first use and
 * the owner code is claimed with POST /claim. OLAT_MCP_SESSION_KEY, OLAT_MCP_OWNER_CODE and
 * OLAT_MCP_BASE_URL may still be set as secrets or variables to pin them.
 */
import { olatSession } from "../server/app.ts";
import { KvStore } from "../storage/kv.ts";
import { type App, createApp, route } from "./routes.ts";
import { CacheApiTexts } from "./worker-cache.ts";

export interface Env {
  OLAT_MCP_KV: KVNamespace;
  OLAT_MCP_SESSION_KEY?: string;
  OLAT_MCP_OWNER_CODE?: string;
  OLAT_MCP_BASE_URL?: string;
}

// One app per isolate and origin, so keys are derived once and the owner-code check's
// queue is shared by the requests this isolate serves.
const apps = new WeakMap<Env, Map<string, Promise<App>>>();

/** The app for ``env`` at ``baseUrl``, built on first use. */
export function appFor(env: Env, baseUrl: string): Promise<App> {
  const byOrigin = apps.get(env) ?? new Map<string, Promise<App>>();
  apps.set(env, byOrigin);
  let app = byOrigin.get(baseUrl);
  if (app === undefined) {
    app = createApp({
      baseUrl,
      store: new KvStore(env.OLAT_MCP_KV),
      sessionKey: env.OLAT_MCP_SESSION_KEY,
      ownerCode: env.OLAT_MCP_OWNER_CODE,
      texts: new CacheApiTexts(),
    });
    app.catch(() => byOrigin.delete(baseUrl));
    byOrigin.set(baseUrl, app);
  }
  return app;
}

/** Touch the OLAT session from the cron trigger, so OLAT does not end it for idling. */
export async function scheduledKeepAlive(env: Env): Promise<boolean> {
  const app = await appFor(env, env.OLAT_MCP_BASE_URL ?? "");
  return olatSession(app.deps).keepAlive();
}

export default {
  async fetch(request, env) {
    const baseUrl = env.OLAT_MCP_BASE_URL || new URL(request.url).origin;
    return route(request, await appFor(env, baseUrl));
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(scheduledKeepAlive(env));
  },
} satisfies ExportedHandler<Env>;
