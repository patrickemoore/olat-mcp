/** The OLAT session's cookies on the wire: a Cookie header out, Set-Cookie headers in. */
import { type Cookie, OLAT_HOST } from "../../storage/session-state.ts";

/** The Cookie request header for ``cookies``. */
export function cookieHeader(cookies: Cookie[]): string {
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

/** ``cookies`` updated by the Set-Cookie headers OLAT answered with; other hosts' are ignored. */
export function mergeCookies(cookies: Cookie[], setCookies: string[]): Cookie[] {
  let merged = [...cookies];
  for (const line of setCookies) {
    const parsed = parseSetCookie(line);
    if (parsed === null || parsed.cookie.domain !== OLAT_HOST) {
      continue;
    }
    const { cookie, gone } = parsed;
    merged = merged.filter((c) => c.name !== cookie.name || c.path !== cookie.path);
    if (!gone) {
      merged.push(cookie);
    }
  }
  return merged;
}

function parseSetCookie(line: string): { cookie: Cookie; gone: boolean } | null {
  const [pair = "", ...attributes] = line.split(";");
  const eq = pair.indexOf("=");
  if (eq <= 0) {
    return null;
  }
  const cookie = { name: pair.slice(0, eq).trim(), value: pair.slice(eq + 1).trim() };
  const attrs = new Map(
    attributes.map((a) => {
      const [key = "", ...value] = a.trim().split("=");
      return [key.toLowerCase(), value.join("=")] as const;
    }),
  );
  const domain = (attrs.get("domain") || OLAT_HOST).replace(/^\./, "").toLowerCase();
  const path = attrs.get("path") || "/";
  const gone = cookie.value === "" || attrs.get("max-age") === "0";
  return { cookie: { ...cookie, domain, path }, gone };
}
