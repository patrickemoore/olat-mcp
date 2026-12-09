import { expect, test } from "vitest";
import { PART_CHARS, paginate } from "../../src/extract/index.ts";

test("short text is one part", () => {
  expect(paginate(["a", "b"])).toEqual(["a\n\nb"]);
});

test("sections are grouped up to the size", () => {
  expect(paginate(["aaaa", "bbbb", "cc"], 10)).toEqual(["aaaa\n\nbbbb", "cc"]);
});

test("huge sections are cut", () => {
  expect(paginate(["x".repeat(25)], 10)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
  expect(paginate(["y".repeat(PART_CHARS + 1)])).toHaveLength(2);
});

test("nothing gives no parts", () => {
  expect(paginate([])).toEqual([]);
  expect(paginate([""])).toEqual([]);
});
