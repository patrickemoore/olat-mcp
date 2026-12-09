import { expect, test } from "vitest";
import { newSession } from "../../src/client/index.ts";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { parseSession, SESSION_KEY, SessionStore } from "../../src/storage/session.ts";

const STATE = newSession(
  [{ name: "JSESSIONID", value: "secret", domain: "lms.uzh.ch", path: "/" }],
  "1",
);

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

test("sessions are read in the Python JSON form, with its defaults", () => {
  const state = parseSession(JSON.stringify({ cookies: [{ name: "a", value: "b" }] }));
  expect(state?.cookies).toEqual([{ name: "a", value: "b", domain: "lms.uzh.ch", path: "/" }]);
  expect(state?.windowId).toMatch(/^\d{10}$/);
  expect(state?.signedInAt).toBeNull();
  const full = { cookies: [], window_id: "7", signed_in_at: "2026-12-01T10:00:00+00:00" };
  expect(parseSession(JSON.stringify(full))).toEqual(newSession([], "7", full.signed_in_at));
});

test.each(["", "null", '{"cookies": {}}', '{"cookies": [3]}'])("rejects %s", (text) => {
  expect(parseSession(text)).toBeNull();
});
