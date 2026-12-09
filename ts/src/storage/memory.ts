import type { PutOptions, Store } from "./store.ts";

interface Entry {
  value: string;
  expires: number;
}

/** A :class:`Store` in process memory, for tests and local runs. */
export class MemoryStore implements Store {
  readonly entries = new Map<string, Entry>();

  private readonly now: () => number;

  /** ``now`` gives the time in milliseconds; tests replace it to travel in time. */
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return null;
    }
    if (entry.expires <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  async put(key: string, value: string, opts: PutOptions = {}): Promise<void> {
    const ttl = opts.ttlSeconds;
    const expires = ttl === undefined ? Number.POSITIVE_INFINITY : this.now() + ttl * 1000;
    this.entries.set(key, { value, expires });
  }

  async delete(key: string): Promise<void> {
    this.entries.delete(key);
  }
}
