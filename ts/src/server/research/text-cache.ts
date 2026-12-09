/**
 * Where the text read from course files is kept between calls, so reading on in a long
 * file needs no new download. Memory by default; the Worker host passes the Cache API.
 */
import { TtlCache } from "../cache.ts";

/** Ten minutes: long enough to read a file part by part. */
export const TEXT_TTL_MS = 10 * 60_000;

/** Text by key, kept for a while. Keys are short strings; values are JSON. */
export interface TextCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

/** A {@link TextCache} in memory, holding the last ``size`` entries. */
export class MemoryTextCache implements TextCache {
  readonly #items: TtlCache<string, string>;

  constructor(size = 16, ttlMs = TEXT_TTL_MS, clock: () => number = Date.now) {
    this.#items = new TtlCache(ttlMs, size, clock);
  }

  async get(key: string): Promise<string | null> {
    return this.#items.get(key) ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.#items.put(key, value);
  }
}
