import { expect, test } from "vitest";
import type { OlatClient } from "../../../src/client/index.ts";
import { MemoryTextCache } from "../../../src/server/research/text-cache.ts";
import { FileTexts, pick } from "../../../src/server/research/texts.ts";
import { bytes, pdf } from "../../extract/samples.ts";

function olat(name: string, data: Uint8Array) {
  const reads: string[] = [];
  const read = async (_c: string, _n: string, path = "") => {
    reads.push(path);
    return { name, data };
  };
  const client = { readFile: read, readDocument: (c: string, n: string) => read(c, n) };
  return { client: client as unknown as OlatClient, reads };
}

test("a PDF is read a window of pages at a time, each window cached", async () => {
  const { client, reads } = olat("a.pdf", pdf([["one"], ["two"], ["three"]]));
  const texts = new FileTexts(new MemoryTextCache(), 2);
  const first = await texts.get(client, "1", "2", "a.pdf");
  expect(first).toEqual({
    name: "a.pdf",
    first: 1,
    texts: ["## Page 1\n\none\n\n## Page 2\n\ntwo\n\n(Pages 1-2 of 3. Read on with part 2 of 2.)"],
    total: 2,
  });
  expect(pick(await texts.get(client, "1", "2", "a.pdf", 2), 2)).toBe("## Page 3\n\nthree");
  await texts.get(client, "1", "2", "a.pdf", 2);
  expect(reads).toEqual(["a.pdf", "a.pdf"]);
  const beyond = await texts.get(client, "1", "2", "a.pdf", 7);
  expect(() => pick(beyond, 7)).toThrow("part must be between 1 and 2");
  expect(reads).toHaveLength(3);
});

test("other files are read whole once; a document node has no path", async () => {
  const { client, reads } = olat("notes.md", bytes("a\n\nb"));
  const texts = new FileTexts(new MemoryTextCache());
  const parts = await texts.get(client, "1", "2", "");
  expect(parts).toEqual({ name: "notes.md", first: 1, texts: ["a\n\nb"], total: 1 });
  await texts.get(client, "1", "2", "", 2);
  expect(reads).toEqual([""]);
  expect(() => pick(parts, 0)).toThrow("part must be between 1 and 1");
});

test("files without text say so", async () => {
  const empty = olat("blank.txt", bytes("  "));
  expect(
    (await new FileTexts(new MemoryTextCache()).get(empty.client, "1", "2", "blank.txt")).texts,
  ).toEqual(["The file has no text layer (it may be scanned images)."]);
  const html = olat("page.html", bytes("<body><h1>Title</h1><p>Text</p></body>"));
  const page = await new FileTexts(new MemoryTextCache()).get(html.client, "1", "2", "page.html");
  expect(page.texts[0]).toBe("# Title\n\nText");
});
