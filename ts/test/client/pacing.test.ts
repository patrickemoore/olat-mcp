import { expect, test } from "vitest";
import { Pacer, systemClock } from "../../src/client/pacing.ts";
import { fakeClock } from "./helpers.ts";

test("spaces requests at least the interval apart", async () => {
  const clock = fakeClock();
  const pacer = new Pacer(clock, 500);
  await pacer.wait();
  expect(clock.sleeps).toEqual([]);
  await pacer.wait();
  await clock.sleep(200);
  await pacer.wait();
  expect(clock.sleeps).toEqual([500, 200, 300]);
});

test("runs work one at a time, even after a failure", async () => {
  const pacer = new Pacer(fakeClock(), 0);
  const order: string[] = [];
  const slow = pacer.exclusive(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    order.push("slow");
    throw new Error("boom");
  });
  const fast = pacer.exclusive(async () => {
    order.push("fast");
    return 1;
  });
  await expect(slow).rejects.toThrow("boom");
  expect(await fast).toBe(1);
  expect(order).toEqual(["slow", "fast"]);
});

test("the system clock sleeps", async () => {
  const start = systemClock.now();
  await systemClock.sleep(5);
  expect(systemClock.now() - start).toBeGreaterThanOrEqual(4);
});
