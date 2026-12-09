import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { extractText } from "../../src/extract/index.ts";
import { MAX_PAGES, pdfPages } from "../../src/extract/pdf.ts";
import { pdf } from "./samples.ts";

const five = pdf(["one", "two", "three", "four", "five"].map((word) => [word]));

test("a page range reads only those pages, keeping their numbers", async () => {
  const doc = await extractText("l.pdf", five, { pages: { first: 2, last: 3 } });
  expect(doc.sections).toEqual(["## Page 2\n\ntwo", "## Page 3\n\nthree"]);
  expect(doc.total).toBe(5);
});

test("a range is clipped to the file", async () => {
  const doc = await extractText("l.pdf", five, { pages: { first: 0, last: 99 } });
  expect(doc.sections).toHaveLength(5);
  const tail = await extractText("l.pdf", five, { pages: { first: 4 } });
  expect(tail.sections).toEqual(["## Page 4\n\nfour", "## Page 5\n\nfive"]);
});

test("a range past the end gives no pages", async () => {
  const doc = await extractText("l.pdf", five, { pages: { first: 9 } });
  expect(doc).toEqual({ sections: [], emptyNote: expect.stringContaining("no text"), total: 5 });
});

test("lines of a page are kept apart", async () => {
  const { texts } = await pdfPages(pdf([["first line", "second line"]]));
  expect(texts[0]).toContain("first line");
  expect(texts[0]).toContain("second line");
});

test("reads at most the first thousand pages", async () => {
  const many = pdf(Array.from({ length: MAX_PAGES + 2 }, () => []));
  const result = await pdfPages(many);
  expect(result.texts).toHaveLength(MAX_PAGES);
  expect(result.total).toBe(MAX_PAGES + 2);
});

test("a password protected PDF is refused", async () => {
  const file = readFileSync(new URL("../fixtures/extract/encrypted.pdf", import.meta.url));
  await expect(pdfPages(new Uint8Array(file))).rejects.toThrow("the PDF is password protected");
});

test("the caller's buffer is left intact", async () => {
  const copy = five.slice();
  await pdfPages(copy);
  expect(copy).toEqual(five);
});
