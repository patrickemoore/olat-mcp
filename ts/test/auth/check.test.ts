import { expect, test } from "vitest";
import { MAX_FAILURES, OwnerCheck, WINDOW } from "../../src/auth/check.ts";
import { OwnerCode } from "../../src/auth/owner-code.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { OWNER } from "../support/owner-server.ts";

function setup(delayMs = 0) {
  const clock = { now: 1_000_000_000 };
  const store = new MemoryStore(() => clock.now);
  const check = new OwnerCheck(new OwnerCode(store, OWNER), store, delayMs, () => clock.now);
  return { clock, check };
}

test("parallel guesses are capped by the lockout", async () => {
  const { check } = setup(20);
  const verdicts = await Promise.all(Array.from({ length: 50 }, () => check.check("guess")));
  expect(verdicts.filter((v) => v === "wrong")).toHaveLength(MAX_FAILURES);
  expect(verdicts.filter((v) => v === "locked")).toHaveLength(50 - MAX_FAILURES);
  expect(await check.check(OWNER)).toBe("locked");
});

test("the lockout ends and old failures are forgotten", async () => {
  const { clock, check } = setup();
  for (let i = 0; i < 9; i++) {
    expect(await check.check("guess")).toBe("wrong");
  }
  clock.now += WINDOW * 1000;
  expect(await check.check("guess")).toBe("wrong");
  for (let i = 0; i < 9; i++) {
    await check.check("guess");
  }
  expect(await check.check(OWNER)).toBe("locked");
  clock.now += WINDOW * 1000;
  expect(await check.check(OWNER)).toBe("ok");
});

test("the right code passes", async () => {
  expect(await setup().check.check(OWNER)).toBe("ok");
});
