import { afterEach, expect, test, vi } from "vitest";
import { OlatClient, SessionExpiredError } from "../../src/client/index.ts";
import { ToolError } from "../../src/server/errors.ts";
import { courseKey, OlatSession } from "../../src/server/session.ts";
import { memorySource, openClient, signedIn } from "../client/helpers.ts";
import { StubOlat } from "../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("keep-alive", async () => {
  const olat = new StubOlat().install();
  const session = new OlatSession(memorySource(signedIn()));
  expect(await session.keepAlive()).toBe(true);
  olat.answers.keepAlive = false;
  expect(await session.keepAlive()).toBe(false);
  olat.fail = new SessionExpiredError("gone");
  expect(await session.keepAlive()).toBe(false);
  olat.fail = new Error("network down");
  await expect(session.keepAlive()).rejects.toThrow("network down");
});

test("status reports when the student signed in", async () => {
  new StubOlat().install();
  const state = { ...signedIn(), signedInAt: "2026-12-01T10:00:00+00:00" };
  expect(await new OlatSession(memorySource(state)).status()).toEqual({
    signedIn: true,
    signedInAt: "2026-12-01T10:00:00+00:00",
  });
});

test("the session is written back only when OLAT changed it", async () => {
  const source = memorySource(signedIn());
  const save = vi.spyOn(source, "save");
  const session = new OlatSession(source);
  let windowId = "77";
  vi.spyOn(OlatClient, "open").mockImplementation(async (from) => {
    const state = (await from.load()) ?? signedIn();
    const close = async () => {
      await from.save({ ...state, windowId });
      await from.save({ ...state, windowId });
    };
    return { close, keepAlive: async () => true } as unknown as OlatClient;
  });
  await session.keepAlive();
  expect(save).not.toHaveBeenCalled();
  windowId = "78";
  await session.keepAlive();
  expect(save).toHaveBeenCalledOnce();
});

test("calls run one at a time, and a failed call does not block the next", async () => {
  new StubOlat().install();
  const session = new OlatSession(memorySource(signedIn()));
  const order: string[] = [];
  const slow = session.open(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    order.push("slow");
    throw new ToolError("first failed");
  });
  const fast = session.open(async () => order.push("fast"));
  await expect(slow).rejects.toThrow("first failed");
  await fast;
  expect(order).toEqual(["slow", "fast"]);
});

test("a course is named by key or by title words", async () => {
  const { client, olat } = await openClient();
  expect(await courseKey(client, " 42 ")).toBe("42");
  expect(olat.calls).toEqual([]);
});
