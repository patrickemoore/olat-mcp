import { expect, test } from "vitest";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SESSION_KEY, SessionStore } from "../../src/storage/session.ts";

const STATE = {
  cookies: [{ name: "JSESSIONID", value: "secret", domain: "lms.uzh.ch", path: "/" }],
  window_id: "1",
  signed_in_at: null,
};

test("only ciphertext is stored, and another key can't read it", async () => {
  const store = new MemoryStore();
  const keys = await deriveKeys(utf8("k".repeat(32)));
  const sessions = new SessionStore(store, keys.session);
  expect(await sessions.load()).toBeNull();
  await sessions.save(STATE);
  expect(await store.get(SESSION_KEY)).not.toContain("secret");
  expect(await sessions.load()).toEqual(STATE);
  expect(await new SessionStore(store, keys.tokens).load()).toBeNull();
  await sessions.clear();
  expect(await sessions.load()).toBeNull();
});
