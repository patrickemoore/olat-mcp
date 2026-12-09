import { expect, test } from "vitest";
import { nodeUrl } from "../../src/client/index.ts";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, DOCUMENT, FOLDER } from "../support/site/data.ts";

test("read_file extracts PDF text", async () => {
  const { mcp } = await siteClient();
  const text = await call(mcp, "read_file", {
    course: "Algorithms",
    node: FOLDER,
    path: "sheet 1.pdf",
  });
  expect(text).toEqual({
    name: "sheet 1.pdf",
    url: nodeUrl(COURSE, FOLDER),
    part: 1,
    parts: 1,
    text: "## Page 1\n\nExercise sheet 1\n\n## Page 2\n\nTask 2: sort the list",
  });
});

test("a PDF is read a page window at a time", async () => {
  const { mcp } = await siteClient({ pdfPages: 1 });
  const args = { course: COURSE, node: FOLDER, path: "sheet 1.pdf" };
  const first = await call(mcp, "read_file", args);
  expect([first.part, first.parts]).toEqual([1, 2]);
  expect(first.text).toBe(
    "## Page 1\n\nExercise sheet 1\n\n(Pages 1-1 of 2. Read on with part 2 of 2.)",
  );
  const second = await call(mcp, "read_file", { ...args, part: 2 });
  expect(second.text).toBe("## Page 2\n\nTask 2: sort the list");
  await expect(call(mcp, "read_file", { ...args, part: 3 })).rejects.toThrow(
    "part must be between 1 and 2",
  );
});

test("a file in a subfolder is downloaded once", async () => {
  const { mcp, site } = await siteClient();
  for (const _ of [1, 2]) {
    const text = await call(mcp, "read_file", {
      course: COURSE,
      node: FOLDER,
      path: "Slides/intro.pdf",
    });
    expect(text.text).toBe("## Page 1\n\nIntroduction slides");
  }
  expect(site.requests.filter((r) => r === "GET /m/dl-intro/")).toHaveLength(1);
});

test("read_file errors", async () => {
  const { mcp } = await siteClient();
  const sheet = { course: COURSE, node: FOLDER, path: "sheet 1.pdf" };
  await expect(call(mcp, "read_file", { ...sheet, part: 2 })).rejects.toThrow(
    "part must be between 1 and 1",
  );
  await expect(call(mcp, "read_file", { ...sheet, path: "notes.txt" })).rejects.toThrow(
    "no downloadable file 'notes.txt'",
  );
  await expect(call(mcp, "read_file", { course: COURSE, node: FOLDER })).rejects.toThrow(
    "is not a document or offers no download",
  );
});

test("read_file reads a document node", async () => {
  const { mcp, site } = await siteClient();
  expect(await call(mcp, "read_file", { course: COURSE, node: DOCUMENT })).toEqual({
    name: "Liste vocabolario.xlsx",
    url: nodeUrl(COURSE, DOCUMENT),
    part: 1,
    parts: 1,
    text: "## Sheet 1\n\ncasa\thouse\ngatto\tcat\nUnità\t1",
  });
  expect(site.unexpected).toEqual([]);
});
