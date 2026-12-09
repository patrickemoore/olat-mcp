/** The routes both hosts serve: the auth routes, /mcp behind a bearer token, and extras. */
import {
  type AuthContext,
  challenge,
  createAuthContext,
  handleAuthRoute,
  verifyBearer,
} from "../auth/index.ts";
import type { ServerDeps } from "../server/app.ts";
import { SeenStore } from "../storage/seen.ts";
import type { Store } from "../storage/store.ts";
import { handleMcp } from "./mcp.ts";
import { olatTouch, olatVerifier, type Touch } from "./olat/keepalive.ts";

/** A host-specific route: a response, or null to fall through. */
export type Extra = (request: Request, app: App) => Promise<Response | null>;

export interface App {
  auth: AuthContext;
  deps: ServerDeps;
  touch: Touch;
}

export interface AppSettings {
  baseUrl: string;
  store: Store;
  sessionKey?: string | undefined;
  ownerCode?: string | undefined;
  /** Talks to OLAT; tests pass a fake. */
  touch?: Touch;
  failureDelayMs?: number;
}

/** Build the app from its settings. */
export async function createApp(settings: AppSettings): Promise<App> {
  const touch = settings.touch ?? olatTouch();
  const auth = await createAuthContext({ ...settings, verifySession: olatVerifier(touch) });
  const deps: ServerDeps = {
    session: auth.session,
    seen: new SeenStore(settings.store),
    baseUrl: auth.baseUrl,
    now: () => new Date(),
  };
  return { auth, deps, touch };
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
