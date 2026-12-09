/** Hostile Office files: unclosed paragraphs, many slides, large totals, broken zips. */
import { afterEach, expect, test } from "vitest";
import { paragraphs, slides } from "../../src/extract/office.ts";
import { limits } from "../../src/extract/package.ts";
import { sheets } from "../../src/extract/sheets.ts";
import { pack, pptx } from "./samples.ts";

const saved = { ...limits };
afterEach(() => {
  Object.assign(limits, saved);
});

test("unclosed paragraphs take linear time", () => {
  const xml = `${"<w:p>".repeat(200_000)}<w:p><w:r><w:t>end</w:t></w:r></w:p>`;
  const start = performance.now();
  expect(paragraphs(pack({ "word/document.xml": xml }))).toEqual(["end"]);
  expect(performance.now() - start).toBeLessThan(2000);
});

test("too many slides are refused", () => {
  limits.maxParts = 2;
  expect(() => slides(pptx([["a"], ["b"], ["c"]]))).toThrow("more than 2 slides or sheets");
});

test("slides too large together are refused", () => {
  limits.maxTotalBytes = 100;
  const slide = `<a:p><a:r><a:t>${"x".repeat(60)}</a:t></a:r></a:p>`;
  const data = pack({ "ppt/slides/slide1.xml": slide, "ppt/slides/slide2.xml": slide });
  expect(() => slides(data)).toThrow("the file is too large to read");
});

test("a huge part is refused", () => {
  limits.maxXmlBytes = 10;
  const data = pack({ "word/document.xml": `<w:p>${" ".repeat(1000)}</w:p>` });
  expect(() => paragraphs(data)).toThrow("word/document.xml is too large to read");
});

test("unclosed sheet tags take linear time", () => {
  const sheet = `${"<row><c>".repeat(100_000)}<row r="1"><c t="inlineStr"><is><t>end</t></is></c></row>`;
  const strings = `${"<si>".repeat(100_000)}<si><t>s</t></si>`;
  const data = pack({ "xl/worksheets/sheet1.xml": sheet, "xl/sharedStrings.xml": strings });
  const start = performance.now();
  expect(sheets(data)).toEqual(["end"]);
  expect(performance.now() - start).toBeLessThan(2000);
});

test("other runs and attributes on text runs", () => {
  const xml =
    '<w:p><w:r><w:t xml:space="preserve">a </w:t><w:t>b&#228;&#x1F600;&lt;&nope;&#0;</w:t></w:r></w:p>';
  expect(paragraphs(pack({ "word/document.xml": xml }))).toEqual(["a bä\u{1F600}<&nope;�"]);
});
