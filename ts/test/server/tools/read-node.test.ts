import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("a course key is used directly", async () => {
  const { mcp, olat } = await stubbed();
  expect(await call(mcp, "read_node", { course: " 42 ", node: "7" })).toEqual({
    title: "Welcome",
    markdown: "# Welcome",
    url: "https://lms.uzh.ch/url/RepositoryEntry/42/CourseNode/7",
  });
  expect(olat.calls).toEqual([["readNode", ["42", "7"]]]);
});
