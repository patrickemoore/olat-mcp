import { expect, test } from "vitest";
import { MemoryTextCache } from "../../../src/server/research/text-cache.ts";

test("texts are kept for a while", async () => {
  let now = 0;
  const cache = new MemoryTextCache(2, 100, () => now);
  await cache.put("a", "1");
  expect(await cache.get("a")).toBe("1");
  now = 100;
  expect(await cache.get("a")).toBeNull();
});
