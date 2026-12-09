/** Course menus kept for a few minutes, so repeated searches don't reload every course. */
import type { OlatClient, TreeNode } from "../../client/index.ts";
import { TtlCache } from "../cache.ts";

/** Menus change rarely, and a stale one only misses a new node. */
export const MENU_TTL_MS = 10 * 60_000;

/** Course menus by course key, each reloaded once it is ``ttlMs`` old. */
export class MenuCache {
  readonly #menus: TtlCache<string, TreeNode[]>;

  constructor(ttlMs = MENU_TTL_MS, clock: () => number = Date.now) {
    this.#menus = new TtlCache(ttlMs, 64, clock);
  }

  /** The menu of ``course``, from memory if it is fresh enough. */
  async get(olat: OlatClient, course: string): Promise<TreeNode[]> {
    return this.#menus.get(course) ?? this.#menus.put(course, await olat.courseTree(course));
  }
}
