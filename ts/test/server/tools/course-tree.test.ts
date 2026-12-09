import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { COURSE, stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("a course named by title is looked up", async () => {
  const { mcp, olat } = await stubbed();
  const result = await call(mcp, "course_tree", { course: "ATAI" });
  expect(result.map((n: { title: string }) => n.title)).toEqual(["ATAI", "Materials"]);
  expect(result[1].url).toMatch(new RegExp(`/${COURSE.key}/CourseNode/2$`));
  expect(result[0].parent_id).toBeNull();
  expect(olat.calls).toEqual([
    ["findCourse", ["ATAI"]],
    ["courseTree", [COURSE.key]],
  ]);
});
