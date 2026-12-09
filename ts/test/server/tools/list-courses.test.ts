import { afterEach, expect, test, vi } from "vitest";
import { call } from "../../support/mcp.ts";
import { COURSE, stubbed } from "../../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("list_courses links each course", async () => {
  const { mcp, olat } = await stubbed();
  const result = await call(mcp, "list_courses", { include_finished: true });
  expect(result[0].url).toBe(`https://lms.uzh.ch/url/RepositoryEntry/${COURSE.key}`);
  expect(result[0].semester).toBe("HS26");
  expect(olat.calls).toEqual([["listCourses", [{ includeFinished: true }]]]);
});
