/**
 * What the client may send to OLAT.
 *
 * - GET only business paths (``/auth/RepositoryEntry/...``), mapper resources (``/m/...``)
 *   and token feeds. Component URLs (``/auth/1%3A2%3A...``) trigger UI actions, logout
 *   among them, so a GET to one is refused.
 * - POST only events on the read-only allow-list (see ajax.ts).
 */

import { OlatError, ReadOnlyViolationError, SessionExpiredError } from "./errors.ts";

export const BASE_URL = "https://lms.uzh.ch";
const SAFE_PATH = /^\/(auth\/[A-Za-z]|m\/|raw\/|rss\/|ical\/)/;
const RELOAD = /window\.location\.replace\("([^"]*)"\s*\+\s*window\.name\)/;
const BODY_CLASS = /<body\b[^>]*?\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

/** The path of ``url`` if a GET to it cannot change anything, else raise. */
export function checkSafeGet(url: string): string {
  const parts = new URL(url, BASE_URL);
  if (parts.origin !== BASE_URL || parts.username || parts.password) {
    throw new ReadOnlyViolationError(`refusing to leave ${BASE_URL}: ${parts.host}`);
  }
  if (!SAFE_PATH.test(parts.pathname)) {
    throw new ReadOnlyViolationError(`refusing GET of non-business path ${parts.pathname}`);
  }
  return parts.pathname + parts.search;
}

/** Whether a page is OLAT's public start page, which it serves once a session is gone. */
export function isSignedOut(html: string): boolean {
  const match = BODY_CLASS.exec(html);
  const classes = match ? (match[1] ?? match[2] ?? match[3] ?? "") : "";
  return classes.split(/\s+/).includes("o_dmz");
}

/** The URL of OLAT's ``window.name`` reload page (without the window id), if it is one. */
export function reloadTarget(html: string): string | null {
  return RELOAD.exec(html.slice(0, 4000))?.[1] ?? null;
}

/** The HTML of a page response, or an error if OLAT refused or the session is gone. */
export function pageHtml(status: number, url: string, html: string): string {
  if (status >= 400) {
    throw new OlatError(`OLAT answered HTTP ${status} for ${new URL(url, BASE_URL).pathname}`);
  }
  checkSignedIn(html);
  return html;
}

/** Raise {@link SessionExpiredError} if ``html`` is OLAT's signed-out start page. */
export function checkSignedIn(html: string): void {
  if (isSignedOut(html)) {
    throw new SessionExpiredError("the OLAT session has expired; sign in again");
  }
}
