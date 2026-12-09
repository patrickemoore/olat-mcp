import { expect, test } from "vitest";
import { parseIcal } from "../../../src/client/feeds/ical.ts";
import { fixture } from "../helpers.ts";

test("ical", () => {
  const [lecture, exam] = parseIcal(fixture("feed.ics"));
  expect(lecture?.summary).toBe("Lecture, week 1");
  expect([lecture?.start, lecture?.end]).toEqual(["20261214T101500", "20261214T120000"]);
  expect(lecture?.location).toBe("BIN 0.K.02");
  expect(lecture?.description).toBe("Bring a laptop\nand charger please");
  expect([exam?.summary, exam?.start, exam?.location]).toEqual(["Exam", "", ""]);
});

test("crlf lines, escapes and stray lines", () => {
  const text =
    "SUMMARY:outside\r\nBEGIN:VEVENT\r\nSUMMARY:a;b\\\\c\\N\r\nnot a field\r\nEND:VEVENT\r\nEND:VEVENT";
  expect(parseIcal(text).map((e) => e.summary)).toEqual(["a;b\\c\n"]);
});
