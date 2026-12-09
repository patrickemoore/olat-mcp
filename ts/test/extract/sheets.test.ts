import { expect, test } from "vitest";
import { extractText } from "../../src/extract/index.ts";
import { pack, xlsx } from "./samples.ts";

test("rows with shared, inline and number cells", async () => {
  const data = xlsx([["casa", "house", "", "3"], ["a &amp; b"]]);
  expect((await extractText("v.xlsx", data)).sections).toEqual([
    "## Sheet 1\n\ncasa\thouse\t\t3\na & b",
  ]);
});

test("a sheet without shared strings and with odd cells", async () => {
  const row =
    '<row r="1"><c t="s"><v>7</v></c><c t="n"></c><c><v>2</v></c></row><row r="2"><c/></row>';
  const data = pack({ "xl/worksheets/sheet1.xml": `<sheetData>${row}</sheetData>` }, true);
  expect((await extractText("v.xlsx", data)).sections).toEqual(["## Sheet 1\n\n7\t\t2"]);
});

test("sheets come in number order", async () => {
  const sheet = (text: string) => `<row><c t="inlineStr"><is><t>${text}</t></is></c></row>`;
  const data = pack({
    "xl/worksheets/sheet10.xml": sheet("ten"),
    "xl/worksheets/sheet2.xml": sheet("two"),
  });
  expect((await extractText("v.xlsx", data)).sections).toEqual([
    "## Sheet 1\n\ntwo",
    "## Sheet 2\n\nten",
  ]);
});
