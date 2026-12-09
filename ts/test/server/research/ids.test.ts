import { expect, test } from "vitest";
import { formatId, parseId } from "../../../src/server/research/ids.ts";

test("ids round-trip", () => {
  expect(parseId(" 42 ")).toEqual({ course: "42" });
  expect(parseId("42/7")).toEqual({ course: "42", node: "7" });
  expect(formatId({ course: "42", node: "7" })).toBe("42/7");
  expect(formatId({ course: "42" })).toBe("42");
});

test("ids for files and threads", () => {
  const doc = parseId("42/7/file/Slides/a b.pdf");
  expect(doc).toEqual({ course: "42", node: "7", file: "Slides/a b.pdf" });
  expect(formatId(doc)).toBe("42/7/file/Slides/a b.pdf");
  expect(formatId(parseId("42/7/thread/3"))).toBe("42/7/thread/3");
});

test.each([
  "",
  "abc",
  "42/",
  "42/7/1",
  "../42",
  "https://x/42",
  "42/7/file/",
  "42/7/thread/x",
  "42/7/file/ x",
])("ids search never returns are refused (%s)", (bad) => {
  expect(() => parseId(bad)).toThrow("not a document id");
});
