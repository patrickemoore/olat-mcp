/** The OLAT session, AES-GCM encrypted in a :class:`Store`. Only ciphertext is stored. */
import type { SessionSource, SessionState } from "../client/index.ts";
import { sessionFromJson, sessionToJson } from "../client/session-json.ts";
import { decrypt, encrypt } from "../crypto/cipher.ts";
import type { Store } from "./store.ts";

export const SESSION_KEY = "session";

/** Read a session in the JSON form the Python package writes, or null if it is not one. */
export function parseSession(text: string): SessionState | null {
  try {
    return sessionFromJson(text);
  } catch {
    return null;
  }
}

/** Load, save and clear the one stored session. */
export class SessionStore implements SessionSource {
  private readonly store: Store;
  private readonly key: CryptoKey;

  /** Keep the session in ``store``, encrypted with ``key``. */
  constructor(store: Store, key: CryptoKey) {
    this.store = store;
    this.key = key;
  }

  /** The stored session, or null if there is none or the key has changed. */
  async load(): Promise<SessionState | null> {
    const sealed = await this.store.get(SESSION_KEY);
    const text = sealed === null ? null : await decrypt(this.key, sealed);
    return text === null ? null : parseSession(text);
  }

  /** Encrypt ``state`` and replace the stored session. */
  async save(state: SessionState): Promise<void> {
    await this.store.put(SESSION_KEY, await encrypt(this.key, sessionToJson(state)));
  }

  /** Delete the stored session. */
  async clear(): Promise<void> {
    await this.store.delete(SESSION_KEY);
  }
}
