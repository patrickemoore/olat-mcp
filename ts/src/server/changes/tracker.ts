/** Remembers when each item was first seen and picks out what is new since a time. */
import { zurichIso } from "../../client/index.ts";
import type { SeenStore } from "../../storage/seen.ts";
import { utcIso } from "../tools/args.ts";
import type { Item } from "./scan.ts";

export const TRACKING_SINCE = "tracking_since";

/** A short hash of an item key, so names of files never reach the store. */
export async function digest(key: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

/** Add first-seen dates for new items; with ``prune`` forget items that are gone. */
export async function record(
  store: SeenStore,
  items: Item[],
  now: Date,
  prune: boolean,
): Promise<Record<string, string>> {
  const seen = await store.load();
  const current = new Set(await Promise.all(items.filter((i) => i.key).map((i) => digest(i.key))));
  const stamp = utcIso(now);
  let updated: Record<string, string> = {
    ...Object.fromEntries([...current].map((k) => [k, stamp])),
    ...seen,
    [TRACKING_SINCE]: seen[TRACKING_SINCE] ?? stamp,
  };
  if (prune) {
    const keep = ([k]: [string, string]) => current.has(k) || k === TRACKING_SINCE;
    updated = Object.fromEntries(Object.entries(updated).filter(keep));
  }
  if (!sameEntries(updated, seen)) {
    await store.save(updated);
  }
  return updated;
}

function sameEntries(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/** When an item changed, as a time and as the text the tool shows. */
export interface Changed {
  at: Date;
  text: string;
}

/** When ``item`` changed: OLAT's own date, else when it was first seen after tracking began. */
export async function changedAt(item: Item, seen: Record<string, string>): Promise<Changed | null> {
  if (item.modified) {
    return { at: item.modified, text: zurichIso(item.modified) };
  }
  const first = item.key ? seen[await digest(item.key)] : undefined;
  if (first === undefined || first === seen[TRACKING_SINCE]) {
    return null; // already there when tracking began: no way to know
  }
  return { at: new Date(first), text: first };
}
