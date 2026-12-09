import { expect, test, vi } from "vitest";
import { utf8 } from "../../../src/crypto/base64.ts";
import { deriveKeys } from "../../../src/crypto/keys.ts";
import { keepAlive, olatTouch, olatVerifier } from "../../../src/hosts/olat/keepalive.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { SessionStore } from "../../../src/storage/session.ts";
import type { SessionState } from "../../../src/storage/session-state.ts";

const STATE: SessionState = {
  cookies: [{ name: "a", value: "1", domain: "lms.uzh.ch", path: "/" }],
  window_id: "1",
  signed_in_at: null,
};
const FRESH: SessionState = {
  ...STATE,
  cookies: [{ name: "a", value: "2", domain: "lms.uzh.ch", path: "/" }],
};

async function sessions() {
  const store = new MemoryStore();
  return {
    store,
    session: new SessionStore(store, (await deriveKeys(utf8("k".repeat(32)))).session),
  };
}

test("the verifier refuses empty, signed-out and unreachable sessions", async () => {
  const verify = olatVerifier(async (s) => (s.cookies[0]?.value === "dead" ? null : FRESH));
  expect(await verify(STATE)).toEqual(FRESH);
  await expect(verify({ ...STATE, cookies: [] })).rejects.toThrow("no cookies");
  await expect(
    verify({ ...STATE, cookies: [{ ...FRESH.cookies[0], value: "dead" } as never] }),
  ).rejects.toThrow("signed the session out");
  const broken = olatVerifier(async () => {
    throw new Error("network down");
  });
  await expect(broken(STATE)).rejects.toThrow("network down");
});

test("keep-alive saves only when OLAT changed the cookies", async () => {
  const { store, session } = await sessions();
  expect(await keepAlive(session, async () => FRESH)).toBe(false);
  await session.save(STATE);
  const put = vi.spyOn(store, "put");
  expect(await keepAlive(session, async (s) => s)).toBe(true);
  expect(put).not.toHaveBeenCalled();
  expect(await keepAlive(session, async () => FRESH)).toBe(true);
  expect(await session.load()).toEqual(FRESH);
  expect(await keepAlive(session, async () => null)).toBe(false);
});

test("the default touch talks to OLAT through the given fetch", async () => {
  const fetcher = (async () => new Response('<body class="x">')) as unknown as typeof fetch;
  expect(await olatTouch(fetcher)(STATE)).toEqual(STATE);
  expect(olatTouch()).toBeTypeOf("function");
});
