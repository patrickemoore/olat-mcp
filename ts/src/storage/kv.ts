import type { PutOptions, Store } from "./store.ts";

/** Workers KV refuses expirations shorter than this many seconds. */
export const KV_MIN_TTL = 60;

/** The part of a Workers KV binding that :class:`KvStore` uses. */
export interface KvNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

/**
 * A :class:`Store` in a Workers KV namespace.
 *
 * KV is eventually consistent across locations (up to about a minute) and the free plan
 * allows 1000 writes a day, so callers write only when something changed.
 */
export class KvStore implements Store {
  private readonly kv: KvNamespace;

  constructor(kv: KvNamespace) {
    this.kv = kv;
  }

  get(key: string): Promise<string | null> {
    return this.kv.get(key);
  }

  put(key: string, value: string, opts: PutOptions = {}): Promise<void> {
    if (opts.ttlSeconds === undefined) {
      return this.kv.put(key, value);
    }
    const ttl = Math.max(KV_MIN_TTL, Math.ceil(opts.ttlSeconds));
    return this.kv.put(key, value, { expirationTtl: ttl });
  }

  delete(key: string): Promise<void> {
    return this.kv.delete(key);
  }
}
