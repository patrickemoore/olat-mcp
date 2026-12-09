import { expect, test } from "vitest";
import { TRACKING_SINCE } from "../../src/server/changes/tracker.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SeenStore } from "../../src/storage/seen.ts";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE } from "../support/site/data.ts";

const LONG_AGO = "2026-01-01T00:00:00+00:00";

async function tracked() {
  const seen = new SeenStore(new MemoryStore());
  return { seen, ...(await siteClient({ seen })) };
}

test("the first call lists dated forum threads", async () => {
  const { mcp, seen } = await tracked();
  const result = await call(mcp, "changes", { since: "2026-12-01T00:00:00Z" });
  expect(result.tracking_since).toBe((await seen.load())[TRACKING_SINCE]);
  expect(new Set(result.changes.map((c: { kind: string }) => c.kind))).toEqual(
    new Set(["forum thread"]),
  );
  expect(result.changes[0].title).toBe("Exam dates");
  expect(result.changes[0].changed).toMatch(/^2026-12-/);
});

test("files and pages seen after tracking began", async () => {
  const { mcp, seen } = await tracked();
  await seen.save({ [TRACKING_SINCE]: LONG_AGO });
  const found: { kind: string; title: string; where: string }[] = (
    await call(mcp, "changes", { course: COURSE })
  ).changes;
  const kinds = found.map((c) => `${c.kind}: ${c.title}`);
  expect(kinds).toContain("file: sheet 1.pdf");
  expect(kinds).toContain("page: Materials");
  expect(found.some((c) => c.kind === "file" && c.where.includes("Slides"))).toBe(true);
});

test("since filters", async () => {
  const { mcp } = await tracked();
  expect((await call(mcp, "changes", { since: "2099-01-01T00:00:00" })).changes).toEqual([]);
  await expect(call(mcp, "changes", { since: "soon" })).rejects.toThrow("not an ISO 8601 time");
});

test("nothing new on the second call", async () => {
  const { mcp, seen } = await tracked();
  await call(mcp, "changes");
  const again = await call(mcp, "changes");
  expect(again.tracking_since).toBe((await seen.load())[TRACKING_SINCE]);
  expect(again.changes.every((c: { kind: string }) => c.kind === "forum thread")).toBe(true);
});
