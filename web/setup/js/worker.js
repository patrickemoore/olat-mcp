/** Talks to the student's own Worker: claims its owner code and asks for pairing links. */

export const BAD_ADDRESS =
  "That is not a Worker address. Paste the https:// address Cloudflare showed after the deploy.";
export const UNREACHABLE =
  "Could not reach your Worker. Check the address; a new Worker can take a minute to start.";
export const WRONG_CODE = "Your Worker did not accept this owner code.";
export const LOCKED = "Too many wrong owner codes. Wait 15 minutes and try again.";

/** The shortest owner code a Worker accepts. */
const MIN_CODE = 20;

/**
 * The origin of the Worker address ``raw``, or undefined if it is not one.
 *
 * Accepts any https origin (a workers.dev address or the student's own domain), with or
 * without the scheme, and with or without a trailing ``/mcp`` copied from elsewhere.
 * @param {string} raw
 * @returns {string | undefined}
 */
export function workerOrigin(raw) {
  const text = raw.trim();
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full)) {
    return undefined;
  }
  const url = new URL(full);
  const plain = ["/", "/mcp", "/mcp/"].includes(url.pathname) && !url.search && !url.hash;
  const named = url.hostname.includes(".") && !url.username && !url.password;
  return url.protocol === "https:" && plain && named ? url.origin : undefined;
}

/**
 * ``fetcher``'s response, or an error that says the Worker could not be reached.
 * @param {typeof fetch} fetcher
 * @param {string} url
 * @param {RequestInit} init
 */
async function call(fetcher, url, init) {
  try {
    return await fetcher(url, init);
  } catch {
    throw new Error(UNREACHABLE);
  }
}

/**
 * Claim the owner code of a fresh Worker; undefined if someone already claimed it, or if the
 * instance has no /claim because its setup chose the code (Google Cloud).
 * @param {string} origin
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string | undefined>}
 */
export async function claim(origin, fetcher = globalThis.fetch.bind(globalThis)) {
  const response = await call(fetcher, `${origin}/claim`, { method: "POST" });
  if (response.status === 409 || response.status === 404) {
    return undefined;
  }
  const body = response.status === 201 ? await response.json().catch(() => ({})) : {};
  const code = body.owner_code;
  if (typeof code !== "string" || code.length < MIN_CODE) {
    throw new Error(`Your Worker answered HTTP ${response.status}. Is this its address?`);
  }
  return code;
}

/**
 * A two-minute link that marks this browser as the owner's, then opens Claude.
 *
 * Also the way to check a pasted owner code: a wrong one is refused here.
 * @param {string} origin
 * @param {string} code
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string>}
 */
export async function pairLink(origin, code, fetcher = globalThis.fetch.bind(globalThis)) {
  const headers = { Authorization: `Bearer ${code}` };
  const response = await call(fetcher, `${origin}/pair`, { method: "POST", headers });
  if (response.status === 401) {
    throw new Error(WRONG_CODE);
  }
  if (response.status === 429) {
    throw new Error(LOCKED);
  }
  if (!response.ok) {
    throw new Error(`Your Worker answered HTTP ${response.status}. Try again in a minute.`);
  }
  return String((await response.json()).url);
}

/**
 * The address to paste into Claude or ChatGPT.
 * @param {string} origin
 */
export function mcpUrl(origin) {
  return `${origin}/mcp`;
}
