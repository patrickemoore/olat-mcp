/**
 * The OLAT session as data: the cookies a browser got for lms.uzh.ch after edu-ID sign-in.
 *
 * The JSON shape is the one the Python package writes (``SessionState.to_json``), so the
 * laptop command, the setup page and the browser extension can push it unchanged.
 */

export const OLAT_HOST = "lms.uzh.ch";

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
}

export interface SessionState {
  cookies: Cookie[];
  /** OLAT keeps UI state per window; the server uses its own window id. */
  window_id: string;
  /** When the student signed in with edu-ID (ISO 8601), if known. */
  signed_in_at: string | null;
}

const STATE_KEYS = new Set(["cookies", "window_id", "signed_in_at"]);
const COOKIE_KEYS = new Set(["name", "value", "domain", "path"]);

/** A fresh window id, as the Python package makes them (ten digits). */
export function newWindowId(): string {
  const [n = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String(1_000_000_000 + (n % 1_000_000_000));
}

/** Read a session, or null unless ``text`` is exactly what ``SessionState.to_json`` writes. */
export function parseSession(text: string): SessionState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || !onlyKeys(raw, STATE_KEYS) || !Array.isArray(raw.cookies)) {
    return null;
  }
  const cookies = raw.cookies.map(parseCookie);
  const windowId = raw.window_id ?? newWindowId();
  const signedIn = raw.signed_in_at ?? null;
  const valid = typeof windowId === "string" && (signedIn === null || typeof signedIn === "string");
  if (!valid || cookies.some((c) => c === null)) {
    return null;
  }
  return { cookies: cookies as Cookie[], window_id: windowId, signed_in_at: signedIn };
}

function parseCookie(raw: unknown): Cookie | null {
  if (!isRecord(raw) || !onlyKeys(raw, COOKIE_KEYS)) {
    return null;
  }
  const cookie: Record<string, unknown> = { domain: OLAT_HOST, path: "/", ...raw };
  const fields = [cookie.name, cookie.value, cookie.domain, cookie.path];
  return fields.every((f) => typeof f === "string") ? (cookie as unknown as Cookie) : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every((k) => allowed.has(k));
}
