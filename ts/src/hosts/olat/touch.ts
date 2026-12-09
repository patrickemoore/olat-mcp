/**
 * One light, read-only request to OLAT with the stored session, as the keep-alive and the
 * check of a pushed session need it: GET the course list, follow OLAT's redirects and its
 * reload page, and tell whether the session is still signed in.
 */
import type { SessionState } from "../../storage/session-state.ts";
import { cookieHeader, mergeCookies } from "./cookies.ts";

export const OLAT_BASE = "https://lms.uzh.ch";
export const COURSES_PATH = "/auth/MyCoursesSite/0";
export const USER_AGENT = "olat-mcp/0.2 (read-only; +https://github.com/patrickemoore/olat-mcp)";
const MAX_HOPS = 8;
const SAFE_PATH = /^\/(auth\/[A-Za-z]|m\/|raw\/|rss\/|ical\/)/;
const RELOAD = /window\.location\.replace\("([^"]*)"\s*\+\s*window\.name\)/;
const BODY_CLASS = /<body[^>]*\sclass="([^"]*)"/i;

/** The full URL of ``path`` if a GET to it cannot change anything on OLAT, else throws. */
export function safeUrl(path: string, windowId: string): string {
  const url = new URL(path, OLAT_BASE);
  if (url.origin !== OLAT_BASE || !SAFE_PATH.test(url.pathname)) {
    throw new Error(`refusing GET of ${url.origin}${url.pathname}`);
  }
  if (!url.searchParams.has("oow")) {
    url.searchParams.set("oow", windowId);
  }
  return url.href;
}

/** Whether ``html`` is OLAT's public start page, which it serves once a session is gone. */
export function isSignedOut(html: string): boolean {
  const classes = BODY_CLASS.exec(html)?.[1] ?? "";
  return classes.split(/\s+/).includes("o_dmz");
}

/** ``state`` with refreshed cookies if OLAT still knows it, null if it is signed out. */
export async function touchOlat(
  state: SessionState,
  fetcher: typeof fetch = fetch,
): Promise<SessionState | null> {
  let url = COURSES_PATH;
  let cookies = state.cookies;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const headers = {
      Cookie: cookieHeader(cookies),
      "User-Agent": USER_AGENT,
      "Accept-Language": "en",
    };
    const response = await fetcher(safeUrl(url, state.window_id), { headers, redirect: "manual" });
    cookies = mergeCookies(cookies, response.headers.getSetCookie());
    const next = await nextStep(response, state.window_id);
    if (typeof next === "boolean") {
      return next ? { ...state, cookies } : null;
    }
    url = next;
  }
  throw new Error(`too many redirects for ${COURSES_PATH}`);
}

/** The URL to go on to, or whether the final page is signed in. */
async function nextStep(response: Response, windowId: string): Promise<string | boolean> {
  const location = response.headers.get("Location");
  if (response.status >= 300 && response.status < 400 && location !== null) {
    return location;
  }
  const html = await response.text();
  const reload = RELOAD.exec(html.slice(0, 4000))?.[1];
  if (reload !== undefined) {
    return reload + windowId;
  }
  if (!response.ok) {
    throw new Error(`OLAT answered HTTP ${response.status}`);
  }
  return !isSignedOut(html);
}
