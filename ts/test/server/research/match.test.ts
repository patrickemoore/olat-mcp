import { expect, test } from "vitest";
import { overlap, words } from "../../../src/server/research/match.ts";

test("words drop stop words and case", () => {
  expect(words("When is the ATAI Exam?")).toEqual(new Set(["atai", "exam"]));
  expect(overlap(new Set(["atai", "exam"]), words("ATAI HS26 Exam dates"))).toBe(2);
  expect(overlap(new Set(["exam"]), words("Examples"))).toBe(0);
  expect(words("Übung für Unità")).toEqual(new Set(["übung", "für", "unità"]));
});
