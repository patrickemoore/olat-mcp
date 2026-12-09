import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("whats_new filters by date and remembers the feed", async () => {
  const { mcp, olat } = await stubbed();
  const everything = await call(mcp, "whats_new");
  expect(everything.map((i: { title: string }) => i.title)).toEqual(["old", "new", "undated"]);
  const recent = await call(mcp, "whats_new", { since: "2026-12-01T00:00:00" });
  expect(recent.map((i: { title: string }) => i.title)).toEqual(["new", "undated"]);
  expect(recent[0].published).toBe("2026-12-08T00:00:00+00:00");
  expect(olat.names.filter((n) => n === "findNewsFeedUrl")).toHaveLength(1);
  expect(await call(mcp, "whats_new", { since: null })).toHaveLength(3);
});
