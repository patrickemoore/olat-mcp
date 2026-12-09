import { expect, test } from "vitest";
import { nodeUrl } from "../../src/client/index.ts";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, FOLDER, FORUM } from "../support/site/data.ts";

test("list_folder at the top", async () => {
  const { mcp } = await siteClient();
  const top = await call(mcp, "list_folder", { course: COURSE, node: FOLDER });
  expect([top.path, top.url]).toEqual(["", nodeUrl(COURSE, FOLDER)]);
  expect(
    top.entries.map((e: { name: string; is_folder: boolean }) => [e.name, e.is_folder]),
  ).toEqual([
    ["Slides", true],
    ["sheet 1.pdf", false],
    ["notes.txt", false],
  ]);
  await expect(call(mcp, "list_folder", { course: COURSE, node: FORUM })).rejects.toThrow(
    `node ${FORUM} is not a folder`,
  );
});

test("list_folder in a subfolder", async () => {
  const { mcp } = await siteClient();
  const sub = await call(mcp, "list_folder", {
    course: "Algorithms",
    node: FOLDER,
    path: "Slides",
  });
  expect(sub.path).toBe("Slides");
  expect(sub.entries).toEqual([
    {
      name: "intro.pdf",
      is_folder: false,
      type: sub.entries[0].type,
      size: "40 bytes",
      created_by: "Example, Teacher",
    },
  ]);
});
