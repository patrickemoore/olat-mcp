import { expect, test } from "vitest";
import { MemoryStore } from "../../src/storage/memory.ts";

test("values expire after their TTL", async () => {
  let now = 0;
  const store = new MemoryStore(() => now);
  await store.put("a", "1", { ttlSeconds: 10 });
  await store.put("b", "2");
  expect(await store.get("a")).toBe("1");
  now = 10_000;
  expect(await store.get("a")).toBeNull();
  expect(store.entries.has("a")).toBe(false);
  expect(await store.get("b")).toBe("2");
  await store.delete("b");
  expect(await store.get("b")).toBeNull();
});
