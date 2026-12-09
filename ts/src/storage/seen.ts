/**
 * Where the changes tool remembers when it first saw each file and menu entry.
 *
 * Only short hashes of item names and dates are kept, never course content: the stored
 * value maps ``hash -> ISO date``.
 */
import type { Store } from "./store.ts";

export const SEEN_KEY = "seen";

export class SeenStore {
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  /** The stored dates, empty if there are none or the value is unreadable. */
  async load(): Promise<Record<string, string>> {
    const text = await this.store.get(SEEN_KEY);
    let data: unknown;
    try {
      data = JSON.parse(text ?? "{}");
    } catch {
      return {};
    }
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return {};
    }
    return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  }

  /** Replace the stored dates. */
  async save(seen: Record<string, string>): Promise<void> {
    await this.store.put(SEEN_KEY, JSON.stringify(seen));
  }
}
