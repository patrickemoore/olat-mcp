import { expect, test } from "vitest";
import { extractText } from "../../src/extract/index.ts";
import { bytes } from "./samples.ts";

const notebook = (value: unknown) => bytes(JSON.stringify(value));

test("Markdown and code cells, without outputs", async () => {
  const cells = [
    { cell_type: "markdown", source: ["# Lab 1\n", "Intro"] },
    { cell_type: "code", source: "print(1)\n", outputs: [{ text: "1" }] },
    { cell_type: "code", source: [] },
  ];
  const data = notebook({ cells, metadata: { kernelspec: { language: "python" } } });
  expect((await extractText("lab.ipynb", data)).sections).toEqual([
    "# Lab 1\nIntro",
    "```python\nprint(1)\n```",
  ]);
});

test("a notebook without a kernel language", async () => {
  const data = notebook({ cells: [{ cell_type: "code", source: "x" }] });
  expect((await extractText("lab.ipynb", data)).sections).toEqual(["```\nx\n```"]);
});

test.each([
  ["not JSON", bytes("{")],
  ["cells that are not a list", notebook({ cells: {} })],
  ["metadata that is not an object", notebook({ cells: [], metadata: [] })],
  ["a kernelspec that is not an object", notebook({ cells: [], metadata: { kernelspec: 1 } })],
  ["a cell that is not an object", notebook({ cells: ["x"] })],
  ["a cell without a type", notebook({ cells: [{ source: "x" }] })],
  ["a source with non-text lines", notebook({ cells: [{ cell_type: "code", source: [1] }] })],
])("refuses %s", async (_, data) => {
  await expect(extractText("lab.ipynb", data)).rejects.toThrow("not a readable Jupyter notebook");
});
