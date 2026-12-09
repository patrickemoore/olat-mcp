/** A small key-value store: Workers KV, Firestore or memory behind one interface. */

/** Options for :meth:`Store.put`. */
export interface PutOptions {
  /** Seconds until the value may be dropped; kept forever when absent. */
  ttlSeconds?: number;
}

/**
 * Somewhere to keep short strings by key.
 *
 * Keys are short ASCII strings such as ``session`` or ``client:abc``. Stores may be
 * eventually consistent (Workers KV is), so callers must not rely on reading their own
 * writes from another instance at once.
 */
export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: PutOptions): Promise<void>;
  delete(key: string): Promise<void>;
}
