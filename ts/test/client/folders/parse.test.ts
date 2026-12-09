import { expect, test } from "vitest";
import { parseFolder } from "../../../src/client/folders/parse.ts";
import { folderPath } from "../../../src/client/folders/path.ts";
import { parseNodeContent } from "../../../src/client/parsing/content.ts";
import { coursePage, fixture } from "../helpers.ts";

test("folder", () => {
  const entries = parseFolder(fixture("folder.html"));
  expect(entries.map((e) => [e.name, e.isFolder, e.type, e.size, e.createdBy])).toEqual([
    ["Slides", true, "Folder", "3 Element(s)", ""],
    ["sheet 1.pdf", false, "pdf", "1.2 MB", "Example, Teacher"],
    ["notes.txt", false, "txt", "2 KB", "Example, Teacher"],
  ]);
  expect(entries[1]?.download).toEqual({
    kind: "form",
    formId: "ofo_200",
    dispatchUri: "o_fi201",
    dispatchEvent: "2",
    params: { download: "1" },
  });
  expect(entries[2]?.download).toBeNull();
  expect(parseNodeContent(coursePage(fixture("folder.html")), "https://x/").isFolder).toBe(true);
});

test("entries named by their title cell", () => {
  const html =
    "<table><thead><tr><th class='o_col_title'></th></tr></thead>" +
    "<tbody><tr class='o_folder_row'><td>a.txt</td></tr><tr class='o_folder_row'></tr></tbody></table>";
  expect(parseFolder(html).map((e) => [e.name, e.type])).toEqual([
    ["a.txt", ""],
    ["", ""],
  ]);
});

test("no folder", () => {
  expect(parseFolder("<p>nothing</p>")).toEqual([]);
});

test("folder path", () => {
  expect(folderPath("")).toBe("");
  expect(folderPath("/Slides/./week 1/")).toBe("/path%3D~~Slides~~week%201/0");
  expect(folderPath("it's (new)!*")).toBe("/path%3D~~it%27s%20%28new%29%21%2A/0");
  expect(() => folderPath("Slides/../secret")).toThrow("'..' is not allowed in folder paths");
});
