/** Turns the browser's lms.uzh.ch cookies into the session that olat-mcp's /session takes. */

export const OLAT_HOST = "lms.uzh.ch";

/** @typedef {{ name: string, value: string, domain: string, path: string }} Cookie */

/**
 * The session JSON for ``cookies``, keeping only lms.uzh.ch's own (never edu-ID's).
 * @param {readonly Cookie[]} cookies
 * @param {Date} [now]
 * @param {() => number} [random] in [0, 1)
 * @returns {{ cookies: Cookie[], window_id: string, signed_in_at: string }}
 */
export function sessionFrom(cookies, now = new Date(), random = Math.random) {
  const kept = cookies
    .map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain.replace(/^\./, ""),
      path: c.path,
    }))
    .filter((c) => c.domain === OLAT_HOST);
  // OLAT keeps UI state per window; the instance uses its own, so it never disturbs a tab.
  const windowId = String(1_000_000_000 + Math.floor(random() * 1_000_000_000));
  return { cookies: kept, window_id: windowId, signed_in_at: now.toISOString().slice(0, 19) };
}

/**
 * Whether ``url`` is a page of OLAT's signed-in area.
 * @param {string | undefined} url
 */
export function isOlatPage(url) {
  return Boolean(url?.startsWith(`https://${OLAT_HOST}/auth/`));
}
