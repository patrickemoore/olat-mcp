/**
 * Remembers the owner's browser, so connecting Claude needs no typed owner code.
 *
 * A caller holding the owner code (the laptop command, the setup page) asks ``POST /pair``
 * for a two-minute ticket and opens ``/remember?ticket=...`` in the student's browser. That
 * sets a sealed, HttpOnly, SameSite=Lax cookie and forwards to Claude's "Add custom
 * connector" dialog; the consent page then only asks the owner to click Connect.
 */
import type { AuthContext } from "./context.ts";
import { allow } from "./cors.ts";
import { cookie, json, redirect } from "./http.ts";
import { deny } from "./owner-routes.ts";
import { errorPage } from "./page.ts";
import { TTL } from "./seal.ts";

export const COOKIE = "olat_mcp_owner";
export const STALE =
  "This link has expired. Run olat-mcp login again, or type your owner code in Claude.";

/** Claude's "Add custom connector" dialog, filled in with this instance. */
export function claudeLink(baseUrl: string): string {
  const target = encodeURIComponent(`${baseUrl}/mcp`);
  return (
    "https://claude.ai/customize/connectors?modal=add-custom-connector" +
    `&connectorName=OLAT&connectorUrl=${target}`
  );
}

/** Whether ``request`` comes from a browser that /remember marked as the owner's. */
export async function remembered(ctx: AuthContext, request: Request): Promise<boolean> {
  return (await ctx.mint.sealer.unseal("browser", cookie(request, COOKIE))) !== null;
}

/** POST /pair: the /remember URL with a fresh ticket; 200, 401 or 429. */
export async function pair(request: Request, ctx: AuthContext): Promise<Response> {
  const denied = await deny(ctx, request);
  if (denied !== null) {
    return allow(denied);
  }
  const ticket = await ctx.mint.sealer.seal("ticket", {});
  return allow(json({ url: `${ctx.baseUrl}/remember?ticket=${ticket}` }));
}

/** GET /remember: set the owner cookie and go on to Claude, if the ticket is still good. */
export async function remember(request: Request, ctx: AuthContext): Promise<Response> {
  const ticket = new URL(request.url).searchParams.get("ticket") ?? "";
  if ((await ctx.mint.sealer.unseal("ticket", ticket)) === null) {
    return errorPage(STALE);
  }
  const value = await ctx.mint.sealer.seal("browser", {});
  const setCookie = `${COOKIE}=${value}; Max-Age=${TTL.browser}; Path=/; HttpOnly; Secure; SameSite=Lax`;
  return redirect(claudeLink(ctx.baseUrl), {
    "Set-Cookie": setCookie,
    "Referrer-Policy": "no-referrer",
  });
}
