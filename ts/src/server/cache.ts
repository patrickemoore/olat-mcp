/**
 * A small in-memory cache with an age limit, so repeated tool calls don't reload OLAT.
 *
 * Nothing here is written anywhere else, and everything is gone when the process stops.
 */

/** Up to ``size`` values, each forgotten once it is ``ttlMs`` milliseconds old. */
export class TtlCache<K, V> {
  readonly #items = new Map<K, { at: number; value: V }>();
  readonly #ttlMs: number;
  readonly #size: number;
  readonly #clock: () => number;

  constructor(ttlMs: number, size = 64, clock: () => number = Date.now) {
    this.#ttlMs = ttlMs;
    this.#size = size;
    this.#clock = clock;
  }

  /** The value for ``key`` if it is fresh enough, else undefined. */
  get(key: K): V | undefined {
    const item = this.#items.get(key);
    this.#items.delete(key);
    if (item === undefined || this.#clock() - item.at >= this.#ttlMs) {
      return undefined;
    }
    this.#items.set(key, item);
    return item.value;
  }

  /** Store ``value``, dropping the least recently used value when full. */
  put(key: K, value: V): V {
    this.#items.delete(key);
    this.#items.set(key, { at: this.#clock(), value });
    for (const oldest of this.#items.keys()) {
      if (this.#items.size <= this.#size) {
        break;
      }
      this.#items.delete(oldest);
    }
    return value;
  }
}
