import { describe, expect, test } from "vitest";
import { ExtractError, extractText } from "../../src/extract/index.ts";
import { bytes, docx, pdf, pptx } from "./samples.ts";

test("PDF pages are labelled", async () => {
  const doc = await extractText("Week 1.PDF", pdf([["Hello world"], ["Second page"]]));
  expect(doc.sections).toEqual(["## Page 1\n\nHello world", "## Page 2\n\nSecond page"]);
  expect(doc.total).toBe(2);
});

test("pptx slides come in number order with entities resolved", async () => {
  const slides = [
    ["Title", "b &amp; c"],
    [],
    ...Array.from({ length: 8 }, (_, i) => [`s${i + 3}`]),
  ];
  const { sections } = await extractText("deck.pptx", pptx(slides));
  expect(sections.slice(0, 3)).toEqual([
    "## Slide 1\n\nTitle\nb & c",
    "## Slide 2",
    "## Slide 3\n\ns3",
  ]);
  expect(sections.at(-1)).toBe("## Slide 10\n\ns10");
});

test("docx paragraphs", async () => {
  expect((await extractText("a.docx", docx(["One", " ", "Two"]))).sections).toEqual(["One", "Two"]);
});

test("text files", async () => {
  expect((await extractText("n.txt", bytes("a\r\n\r\n\r\nb"))).sections).toEqual(["a", "b"]);
  const latin1 = new Uint8Array([0x6e, 0x61, 0xef, 0x76, 0x65, 0x80]);
  expect((await extractText("l.csv", latin1)).sections).toEqual(["naïve\u0080"]);
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]);
  expect((await extractText("b.md", bom)).sections).toEqual(["hi"]);
});

test("HTML goes through the given converter, or comes out as plain text", async () => {
  const page = bytes("<html><body><h1>Hi</h1><p>there</p></body></html>");
  const toMarkdown = (body: { tagName: string; text: string }) => `${body.tagName}:${body.text}`;
  expect((await extractText("p.html", page, { htmlToMarkdown: toMarkdown })).sections).toEqual([
    "BODY:Hithere",
  ]);
  expect((await extractText("p.htm", bytes("<h1>Hi</h1><p>there</p>"))).sections).toEqual([
    "Hi\nthere",
  ]);
  expect((await extractText("e.html", bytes(""))).emptyNote).toContain("no text layer");
});

test("a PDF without text has a note", async () => {
  const doc = await extractText("scan.pdf", pdf([[]]));
  expect(doc.sections).toEqual([]);
  expect(doc.emptyNote).toBe("The file has no text layer (it may be scanned images).");
});

describe("unreadable files", () => {
  test.each([
    ["a.zip", "", "can't read text from .zip; supported: .bib, .c, .cpp, .csv, .docx, .htm"],
    ["Makefile", "", "can't read text from files without an extension"],
    [".bashrc", "", "files without an extension"],
    ["dir/notes.", "", "files without an extension"],
    ["a.pdf", "not a pdf", "not a readable PDF: "],
    ["a.pptx", "not a zip", "not a readable Office file"],
    ["a.ipynb", "{}", "not a readable Jupyter notebook"],
    ["b.ipynb", "[1]", "not a readable Jupyter notebook"],
  ])("%s", async (name, data, error) => {
    const result = extractText(name, bytes(data));
    await expect(result).rejects.toThrow(ExtractError);
    await expect(result).rejects.toThrow(error);
  });

  test("a docx without its document part", async () => {
    await expect(extractText("a.docx", pptx([["x"]]))).rejects.toThrow(
      "not a readable Office file: word/document.xml is missing",
    );
  });
});

test("suffixes are found in the last path segment, whatever their case", async () => {
  expect((await extractText("folder.v2/Notes.TXT/", bytes("x"))).sections).toEqual(["x"]);
});
