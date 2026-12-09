import { expect, test } from "vitest";
import { decrypt, encrypt } from "../../src/crypto/cipher.ts";
import { deriveKeys, MASTER_KEY, masterSecret } from "../../src/crypto/keys.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import type { Store } from "../../src/storage/store.ts";

test("derived keys differ per purpose and are stable", async () => {
  const master = await masterSecret("s".repeat(32), new MemoryStore());
  const [a, b] = [await deriveKeys(master), await deriveKeys(master)];
  const sealed = await encrypt(a.tokens, "x");
  expect(await decrypt(b.tokens, sealed)).toBe("x");
  expect(await decrypt(a.clients, sealed)).toBeNull();
  expect(await decrypt(a.session, sealed)).toBeNull();
});

test("a configured secret must be long", async () => {
  await expect(masterSecret("short", new MemoryStore())).rejects.toThrow("at least 32");
});

test("without a secret, one is generated once and kept in the store", async () => {
  const store = new MemoryStore();
  const first = await masterSecret(undefined, store);
  expect(await store.get(MASTER_KEY)).not.toBeNull();
  expect(await masterSecret("", store)).toEqual(first);
  await store.put(MASTER_KEY, "damaged");
  expect(await masterSecret(undefined, store)).not.toEqual(first);
});

test("a store that loses the generated key is an error", async () => {
  const lossy: Store = { get: async () => null, put: async () => {}, delete: async () => {} };
  await expect(masterSecret(undefined, lossy)).rejects.toThrow("did not keep");
});
