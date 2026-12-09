import { expect, test } from "vitest";
import { parseTime, utcIso } from "../../../src/server/tools/args.ts";

test.each([
  ["2026-12-08T10:00:00Z", "2026-12-08T10:00:00.000Z"],
  ["2026-12-08T11:00:00+02:00", "2026-12-08T09:00:00.000Z"],
  ["2026-12-08T10:00:00", "2026-12-08T10:00:00.000Z"],
  ["2026-12-08 10:00", "2026-12-08T10:00:00.000Z"],
  ["2026-12-08", "2026-12-08T00:00:00.000Z"],
])("%s is a time", (text, iso) => {
  expect(parseTime(text)?.toISOString()).toBe(iso);
});

test("no time, or not a time", () => {
  expect(parseTime(null)).toBeNull();
  expect(parseTime("")).toBeNull();
  expect(() => parseTime("tomorrow")).toThrow("not an ISO 8601 time: tomorrow");
  expect(() => parseTime("2026-13-45")).toThrow("not an ISO 8601 time");
});

test("times are shown in UTC with seconds", () => {
  expect(utcIso(new Date("2026-12-08T10:00:00.123Z"))).toBe("2026-12-08T10:00:00+00:00");
});
