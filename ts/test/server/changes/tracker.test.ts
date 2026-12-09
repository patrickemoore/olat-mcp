import { expect, test } from "vitest";
import type { Item } from "../../../src/server/changes/scan.ts";
import { changedAt, digest, record, TRACKING_SINCE } from "../../../src/server/changes/tracker.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { SeenStore } from "../../../src/storage/seen.ts";

const DAY1 = new Date("2026-12-01T00:00:00Z");
const DAY2 = new Date("2026-12-02T00:00:00Z");
const item = (kind: string, title: string, key: string, modified?: Date): Item => ({
  kind,
  title,
  where: "C",
  url: "u",
  key,
  ...(modified ? { modified } : {}),
});
const OLD = item("file", "a.pdf", "1/2/a.pdf/1 MB");
const NEW = item("file", "b.pdf", "1/2/b.pdf/2 MB");
const THREAD = item("forum thread", "Exam", "", DAY1);
const store = () => new SeenStore(new MemoryStore());

test("the first scan sets the baseline", async () => {
  const seen = store();
  const dates = await record(seen, [OLD, THREAD], DAY1, true);
  const stamp = "2026-12-01T00:00:00+00:00";
  expect(dates).toEqual({ [await digest(OLD.key)]: stamp, [TRACKING_SINCE]: stamp });
  expect(await seen.load()).toEqual(dates);
  expect(await changedAt(OLD, dates)).toBeNull();
  expect(await changedAt(THREAD, dates)).toEqual({ at: DAY1, text: "2026-12-01T01:00:00+01:00" });
});

test("later items get their first-seen date", async () => {
  const seen = store();
  await record(seen, [OLD], DAY1, true);
  const dates = await record(seen, [OLD, NEW], DAY2, false);
  expect(await changedAt(NEW, dates)).toEqual({ at: DAY2, text: "2026-12-02T00:00:00+00:00" });
  expect(await changedAt(OLD, dates)).toBeNull();
  expect(await changedAt(item("page", "x", "never-seen"), dates)).toBeNull();
});

test("prune forgets items that are gone", async () => {
  const seen = store();
  await record(seen, [OLD, NEW], DAY1, true);
  const kept = await record(seen, [NEW], DAY2, false);
  expect(Object.keys(kept).sort()).toEqual(
    [await digest(OLD.key), await digest(NEW.key), TRACKING_SINCE].sort(),
  );
  const pruned = await record(seen, [NEW], DAY2, true);
  expect(Object.keys(pruned).sort()).toEqual([await digest(NEW.key), TRACKING_SINCE].sort());
});

test("the digest hides names", async () => {
  expect(await digest(OLD.key)).not.toContain("a.pdf");
  expect(await digest(OLD.key)).toMatch(/^[0-9a-f]{16}$/);
});
