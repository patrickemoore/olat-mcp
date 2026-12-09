import { expect, test } from "vitest";
import type { OlatClient } from "../../../src/client/index.ts";
import { MenuCache } from "../../../src/server/research/menus.ts";
import { TREE } from "../../support/stub-olat.ts";

test("menus are reused until they expire", async () => {
  let now = 0;
  let loads = 0;
  const courseTree = async () => {
    loads += 1;
    return TREE;
  };
  const olat = { courseTree } as unknown as OlatClient;
  const cache = new MenuCache(60, () => now);
  expect(await cache.get(olat, "42")).toEqual(TREE);
  now = 59;
  await cache.get(olat, "42");
  expect(loads).toBe(1);
  now = 60;
  await cache.get(olat, "42");
  expect(loads).toBe(2);
  expect(new MenuCache()).toBeInstanceOf(MenuCache);
});
