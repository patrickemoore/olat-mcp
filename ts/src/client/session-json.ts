/** The session's JSON form, the same one the Python package reads and writes. */

import { ValueError } from "./errors.ts";
import { type Cookie, newWindowId, OLAT_HOST, type SessionState } from "./session.ts";

const NOT_A_SESSION = "not an OLAT session";
const COOKIE_KEYS = new Set(["name", "value", "domain", "path"]);
const SESSION_KEYS = new Set(["cookies", "window_id", "signed_in_at"]);

/** Serialise for storage or export. */
export function sessionToJson(state: SessionState): string {
  return JSON.stringify({
    cookies: state.cookies.map(({ name, value, domain, path }) => ({ name, value, domain, path })),
    window_id: state.windowId,
    signed_in_at: state.signedInAt,
  });
}

/** Load from {@link sessionToJson} output; anything else raises {@link ValueError}. */
export function sessionFromJson(data: string): SessionState {
  const raw = parseObject(data);
  if (!(raw && onlyKeys(raw, SESSION_KEYS) && Array.isArray(raw.cookies))) {
    throw new ValueError(NOT_A_SESSION);
  }
  const windowId = raw.window_id ?? newWindowId();
  const signedInAt = raw.signed_in_at ?? null;
  if (typeof windowId !== "string" || !(signedInAt === null || typeof signedInAt === "string")) {
    throw new ValueError(NOT_A_SESSION);
  }
  return { cookies: raw.cookies.map(toCookie), windowId, signedInAt };
}

type Raw = Record<string, unknown>;

function parseObject(data: string): Raw | null {
  try {
    const value: unknown = JSON.parse(data);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(raw: Raw, allowed: Set<string>): boolean {
  return Object.keys(raw).every((key) => allowed.has(key));
}

function toCookie(value: unknown): Cookie {
  if (!(isObject(value) && onlyKeys(value, COOKIE_KEYS))) {
    throw new ValueError(NOT_A_SESSION);
  }
  const { name, value: content, domain = OLAT_HOST, path = "/" } = value;
  if (
    typeof name === "string" &&
    typeof content === "string" &&
    typeof domain === "string" &&
    typeof path === "string"
  ) {
    return { name, value: content, domain, path };
  }
  throw new ValueError(NOT_A_SESSION);
}
