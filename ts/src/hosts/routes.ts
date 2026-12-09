/** The routes both hosts serve: the auth routes, /mcp behind a bearer token, and extras. */
import {
  type AuthContext,
  challenge,
  createAuthContext,
  handleAuthRoute,
  verifyBearer,
} from "../auth/index.ts";
import { type ClientOptions, type SessionState, verify } from "../client/index.ts";
import type { ServerDeps } from "../server/app.ts";
import type { TextCache } from "../server/research/text-cache.ts";
import { SeenStore } from "../storage/seen.ts";
import type { Store } from "../storage/store.ts";
import { handleMcp } from "./mcp.ts";

/** A host-specific route: a response, or null to fall through. */
export type Extra = (request: Request, app: App) => Promise<Response | null>;

export interface App {
  auth: AuthContext;
  deps: ServerDeps;
}

export interface AppSettings {
  baseUrl: string;
  store: Store;
  sessionKey?: string | undefined;
  ownerCode?: string | undefined;
  /** How the client talks to OLAT; tests pass a fake fetch. */
  olat?: ClientOptions;
  /** PDF pages read_file reads per part. */
  pdfPages?: number;
  /** Where file texts are kept between calls. */
  texts?: TextCache;
  failureDelayMs?: number;
}

/** Build the app from its settings. */
export async function createApp(settings: AppSettings): Promise<App> {
  const olat = settings.olat ?? {};
  const verifySession = (state: SessionState) => verify(state, olat);
  const auth = await createAuthContext({ ...settings, verifySession });
  const deps: ServerDeps = {
    session: auth.session,
    seen: new SeenStore(settings.store),
    baseUrl: auth.baseUrl,
    now: () => new Date(),
    olat,
    pdfPages: settings.pdfPages,
    texts: settings.texts,
  };
  return { auth, deps };
}

/** Answer ``request``. */
export async function route(request: Request, app: App, extra?: Extra): Promise<Response> {
  const auth = await handleAuthRoute(request, app.auth);
  if (auth !== null) {
    return auth;
  }
  if (new URL(request.url).pathname === "/mcp") {
    const allowed = await verifyBearer(request, app.auth);
    return allowed ? handleMcp(request, app.deps) : challenge(app.auth);
  }
  return (await extra?.(request, app)) ?? new Response("Not found", { status: 404 });
}
