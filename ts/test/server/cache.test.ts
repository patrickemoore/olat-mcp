import { expect, test } from "vitest";
import { TtlCache } from "../../src/server/cache.ts";

test("values expire", () => {
  let now = 0;
  const cache = new TtlCache<string, number>(10, 64, () => now);
  expect(cache.put("a", 1)).toBe(1);
  now = 9.9;
  expect(cache.get("a")).toBe(1);
  now = 10;
  expect(cache.get("a")).toBeUndefined();
  expect(cache.get("a")).toBeUndefined();
});

test("the least recently used value goes first", () => {
  const cache = new TtlCache<string, number>(10_000, 2);
  cache.put("a", 1);
  cache.put("b", 2);
  cache.get("a");
  cache.put("c", 3);
  expect([cache.get("a"), cache.get("b"), cache.get("c")]).toEqual([1, undefined, 3]);
});
