import { expect, test, vi } from "vitest";
import { KV_MIN_TTL, KvStore } from "../../src/storage/kv.ts";

test("passes calls through and raises short TTLs to the KV minimum", async () => {
  const kv = {
    get: vi.fn(async () => "v"),
    put: vi.fn(async () => {}),
    delete: vi.fn(async () => {}),
  };
  const store = new KvStore(kv);
  expect(await store.get("k")).toBe("v");
  await store.put("k", "v");
  await store.put("k", "v", { ttlSeconds: 5 });
  await store.put("k", "v", { ttlSeconds: 90.5 });
  await store.delete("k");
  expect(kv.put.mock.calls).toEqual([
    ["k", "v"],
    ["k", "v", { expirationTtl: KV_MIN_TTL }],
    ["k", "v", { expirationTtl: 91 }],
  ]);
  expect(kv.delete).toHaveBeenCalledWith("k");
});
