/**
 * The OLAT session as data, and where it is stored.
 *
 * A session is the set of cookies a browser got for lms.uzh.ch after the edu-ID sign-in.
 * It is plain data so it can move between the sign-in step (a browser on the student's
 * laptop) and wherever the client runs. Where it is kept is up to the host.
 */

export const OLAT_HOST = "lms.uzh.ch";

/** One browser cookie. */
export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
}

/** Everything needed to resume an OLAT session. */
export interface SessionState {
  cookies: Cookie[];
  /**
   * OLAT keeps UI state per browser window. The client uses its own window id so it
   * never disturbs a tab the student has open with the same session.
   */
  windowId: string;
  /** When the student signed in with edu-ID (ISO 8601), if known. */
  signedInAt: string | null;
}

/** Somewhere to keep one user's session. */
export interface SessionSource {
  /** The stored session, or null. */
  load(): Promise<SessionState | null>;
  /** Store ``state``, replacing any previous one. */
  save(state: SessionState): Promise<void>;
}

/** A cookie for lms.uzh.ch, valid on the whole site unless ``path`` says otherwise. */
export function cookie(name: string, value: string, domain = OLAT_HOST, path = "/"): Cookie {
  return { name, value, domain, path };
}

/** A fresh random window id, a ten-digit number as OLAT uses. */
export function newWindowId(): string {
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String((random % 1_000_000_000) + 1_000_000_000);
}

/** A session holding ``cookies``, with a new window id unless one is given. */
export function newSession(
  cookies: Cookie[],
  windowId: string = newWindowId(),
  signedInAt: string | null = null,
): SessionState {
  return { cookies, windowId, signedInAt };
}

/** A cookie as browsers report it (Playwright, CDP, the extension). */
export interface BrowserCookie {
  name: unknown;
  value: unknown;
  domain?: unknown;
  path?: unknown;
}

/** Build a session from browser cookies, keeping only OLAT's own. */
export function sessionFromBrowserCookies(
  cookies: BrowserCookie[],
  now = new Date(),
): SessionState {
  const kept = cookies
    .filter((c) => String(c.domain ?? "").replace(/^\.+/, "") === OLAT_HOST)
    .map((c) => cookie(String(c.name), String(c.value), OLAT_HOST, String(c.path)));
  return newSession(kept, newWindowId(), now.toISOString().replace(/\.\d+Z$/, "+00:00"));
}
