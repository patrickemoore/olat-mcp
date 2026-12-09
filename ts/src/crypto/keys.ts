/**
 * Per-purpose AES keys derived with HKDF from one master secret.
 *
 * Deriving one key per purpose keeps a value sealed for one use from ever opening under
 * another, e.g. an OAuth token as the OLAT session. The master secret is either configured
 * (OLAT_MCP_SESSION_KEY) or, when none is, generated on first use and kept in the store.
 * A generated key protects the session against anyone who sees a single stored value, but
 * not against someone who can read the whole store: the key sits next to the ciphertext.
 * On Workers both are in the student's own Cloudflare account, so that is the trade made
 * for having no secret to type.
 */
import type { Store } from "../storage/store.ts";
import { fromBase64Url, randomToken, utf8 } from "./base64.ts";

export const PURPOSES = {
  tokens: "olat-mcp oauth tokens",
  clients: "olat-mcp oauth clients",
  session: "olat-mcp session",
} as const;
export type Purpose = keyof typeof PURPOSES;
export type Keys = Record<Purpose, CryptoKey>;

/** Store key of a generated master secret. */
export const MASTER_KEY = "keys:master";
/** Shortest configured secret accepted: 32 characters carry enough entropy for any encoding. */
export const MIN_SECRET = 32;

/** All purpose keys for ``master``. */
export async function deriveKeys(master: Uint8Array<ArrayBuffer>): Promise<Keys> {
  const base = await crypto.subtle.importKey("raw", master, "HKDF", false, ["deriveKey"]);
  const derive = (info: string) =>
    crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: utf8(info) },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  const [tokens, clients, session] = await Promise.all([
    derive(PURPOSES.tokens),
    derive(PURPOSES.clients),
    derive(PURPOSES.session),
  ]);
  return { tokens, clients, session };
}

/** The master secret: ``secret`` if configured, else the one kept in ``store``. */
export async function masterSecret(
  secret: string | undefined,
  store: Store,
): Promise<Uint8Array<ArrayBuffer>> {
  if (secret !== undefined && secret !== "") {
    if (secret.length < MIN_SECRET) {
      throw new Error(`the session key must be at least ${MIN_SECRET} characters`);
    }
    return utf8(secret);
  }
  return utf8(await storedSecret(store));
}

async function storedSecret(store: Store): Promise<string> {
  const known = await storedValue(store);
  if (known !== null) {
    return known;
  }
  await store.put(MASTER_KEY, randomToken(32));
  // Read back, so that of two isolates generating at once both settle on the stored one.
  const stored = await storedValue(store);
  if (stored === null) {
    throw new Error("the store did not keep the generated session key");
  }
  return stored;
}

async function storedValue(store: Store): Promise<string | null> {
  const value = await store.get(MASTER_KEY);
  return value !== null && fromBase64Url(value)?.length === 32 ? value : null;
}
