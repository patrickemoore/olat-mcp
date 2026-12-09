import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("forum_threads, then read_thread", async () => {
  const { mcp, olat } = await stubbed();
  const threads = await call(mcp, "forum_threads", { course: "42", node: "9" });
  expect(threads[0]).toEqual({
    index: 0,
    title: "Exam?",
    author: "A",
    last_modified: "1.12.2026",
    posts: 3,
    unread: 1,
  });
  const thread = await call(mcp, "read_thread", { course: "42", node: "9", index: 0 });
  expect(thread.posts[0].markdown).toBe("When?");
  expect(olat.calls.at(-1)).toEqual(["readThread", ["42", "9", 0]]);
});

test("a thread index must be a whole number", async () => {
  const { mcp } = await stubbed();
  await expect(call(mcp, "read_thread", { course: "42", node: "9", index: "x" })).rejects.toThrow();
});
