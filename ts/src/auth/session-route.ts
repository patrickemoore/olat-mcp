/** Lets the student's laptop or browser push or clear the OLAT session with the owner code. */
import { parseSession } from "../storage/session-state.ts";
import type { AuthContext } from "./context.ts";
import { allow } from "./cors.ts";
import { deny } from "./owner-routes.ts";

/** A session is a handful of cookies. */
export const MAX_BODY = 64 * 1024;
export const BAD_BODY = "Body must be a session as olat-mcp writes it.";
export const SIGNED_OUT =
  "OLAT says this session is signed out. Sign in to lms.uzh.ch and try again.";

/**
 * POST /session: save the session in the body if OLAT accepts it; 204, 400, 401, 422, 429.
 *
 * A signed-out session never replaces a working one.
 */
export async function pushSession(request: Request, ctx: AuthContext): Promise<Response> {
  const denied = await deny(ctx, request);
  if (denied !== null) {
    return allow(denied);
  }
  const body = new Uint8Array(await request.arrayBuffer());
  const text = body.length > MAX_BODY ? null : decode(body);
  const state = text === null ? null : parseSession(text);
  if (state === null) {
    return allow(new Response(BAD_BODY, { status: 400 }));
  }
  let fresh: typeof state;
  try {
    fresh = await ctx.verifySession(state);
  } catch {
    return allow(new Response(SIGNED_OUT, { status: 422 }));
  }
  await ctx.session.save(fresh);
  return allow(new Response(null, { status: 204 }));
}

/** DELETE /session: forget the stored session (``olat-mcp logout``); 204, 401 or 429. */
export async function clearSession(request: Request, ctx: AuthContext): Promise<Response> {
  const denied = await deny(ctx, request);
  if (denied !== null) {
    return allow(denied);
  }
  await ctx.session.clear();
  return allow(new Response(null, { status: 204 }));
}

function decode(body: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(body);
  } catch {
    return null;
  }
}
