import { expect, test } from "vitest";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SEEN_KEY, SeenStore } from "../../src/storage/seen.ts";

test("keeps the dates and reads damaged values as empty", async () => {
  const store = new MemoryStore();
  const seen = new SeenStore(store);
  expect(await seen.load()).toEqual({});
  await seen.save({ abc: "2026-12-01" });
  expect(await seen.load()).toEqual({ abc: "2026-12-01" });
  for (const bad of ["{", "[1]", "null"]) {
    await store.put(SEEN_KEY, bad);
    expect(await seen.load()).toEqual({});
  }
  await store.put(SEEN_KEY, '{"a": 1}');
  expect(await seen.load()).toEqual({ a: "1" });
});
