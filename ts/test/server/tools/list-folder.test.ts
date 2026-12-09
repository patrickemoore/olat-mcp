import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("list_folder leaves out internal fields", async () => {
  const { mcp, olat } = await stubbed();
  const result = await call(mcp, "list_folder", { course: "42", node: "7", path: "Slides" });
  expect([result.path, result.url]).toEqual([
    "Slides",
    "https://lms.uzh.ch/url/RepositoryEntry/42/CourseNode/7",
  ]);
  expect(result.entries.map((e: { name: string }) => e.name)).toEqual(["Slides", "a.pdf"]);
  expect(result.entries[1]).toEqual({
    name: "a.pdf",
    is_folder: false,
    type: "PDF",
    size: "1 MB",
    created_by: "T",
  });
  expect(olat.calls).toEqual([["listFolder", ["42", "7", "Slides"]]]);
});
