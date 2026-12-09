/** A small cookie jar over the session's cookies: what to send, and what OLAT sets. */

import { type Cookie, OLAT_HOST } from "./session.ts";

/** The ``Cookie`` header for a request to ``path`` on lms.uzh.ch, or null if none apply. */
export function cookieHeader(cookies: readonly Cookie[], path: string): string | null {
  const sent = cookies.filter((c) => pathMatches(path, c.path) && hostMatches(c.domain));
  return sent.length ? sent.map((c) => `${c.name}=${c.value}`).join("; ") : null;
}

/** Take over the cookies OLAT set in ``headers`` for a request to ``path``. */
export function storeCookies(cookies: Cookie[], headers: Headers, path: string, now: number): void {
  for (const line of headers.getSetCookie()) {
    const parsed = parseSetCookie(line, path, now);
    if (parsed) {
      const index = cookies.findIndex((c) => sameCookie(c, parsed.cookie));
      if (index >= 0) {
        cookies.splice(index, 1);
      }
      if (!parsed.expired) {
        cookies.splice(index >= 0 ? index : cookies.length, 0, parsed.cookie);
      }
    }
  }
}

function sameCookie(a: Cookie, b: Cookie): boolean {
  return a.name === b.name && a.domain === b.domain && a.path === b.path;
}

function hostMatches(domain: string): boolean {
  return domain === OLAT_HOST || OLAT_HOST.endsWith(`.${domain}`);
}

function pathMatches(path: string, cookiePath: string): boolean {
  return (
    path === cookiePath ||
    (path.startsWith(cookiePath) && (cookiePath.endsWith("/") || path[cookiePath.length] === "/"))
  );
}

/** The directory of ``path``, the default path of a cookie set without one. */
function defaultPath(path: string): string {
  const end = path.lastIndexOf("/");
  return end > 0 ? path.slice(0, end) : "/";
}

interface SetCookie {
  cookie: Cookie;
  expired: boolean;
}

function parseSetCookie(line: string, requestPath: string, now: number): SetCookie | null {
  const [pair = "", ...attributes] = line.split(";");
  const eq = pair.indexOf("=");
  if (eq <= 0) {
    return null;
  }
  const attrs = new Map(attributes.map(splitAttribute));
  const cookie: Cookie = {
    name: pair.slice(0, eq).trim(),
    value: pair.slice(eq + 1).trim(),
    domain: (attrs.get("domain") || OLAT_HOST).replace(/^\.+/, ""),
    path: attrs.get("path")?.startsWith("/")
      ? (attrs.get("path") ?? "/")
      : defaultPath(requestPath),
  };
  return { cookie, expired: isExpired(attrs, now) };
}

function splitAttribute(attribute: string): [string, string] {
  const eq = attribute.indexOf("=");
  const key = (eq < 0 ? attribute : attribute.slice(0, eq)).trim().toLowerCase();
  return [key, eq < 0 ? "" : attribute.slice(eq + 1).trim()];
}

function isExpired(attrs: Map<string, string>, now: number): boolean {
  const maxAge = attrs.get("max-age");
  if (maxAge !== undefined && /^-?\d+$/.test(maxAge)) {
    return Number(maxAge) <= 0;
  }
  const expires = attrs.get("expires");
  return expires !== undefined && Date.parse(expires) <= now;
}
