import { afterEach, expect, test, vi } from "vitest";
import type { TreeNode } from "../../../src/client/index.ts";
import { call } from "../../support/mcp.ts";
import { stubbed, TREE } from "../../support/stub-olat.ts";

const TASK: TreeNode = {
  id: "3",
  title: "Sheet 1",
  type: "task",
  depth: 1,
  parentId: "1",
  hasChildren: false,
};
const step = (title: string, dueText: string, due: Date | null) => ({
  title,
  status: "Open",
  dueText,
  due,
  note: "",
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function withTask(result: unknown) {
  const stub = await stubbed();
  stub.olat.answers.courseTree = [...TREE, TASK];
  stub.olat.answers.assessment = {
    steps: [
      step("Undated", "ask the teacher", null),
      step("Submit", "soon", new Date("2026-12-10T12:00:00Z")),
      step("Plain", "", null),
    ],
    result,
  };
  return stub;
}

test("deadlines put dated steps first and keep undated ones", async () => {
  const { mcp } = await withTask(null);
  const found = await call(mcp, "deadlines", { course: "42" });
  expect(found.map((d: { step: string; due: string | null }) => [d.step, d.due])).toEqual([
    ["Submit", "2026-12-10T13:00:00+01:00"],
    ["Undated", null],
  ]);
  expect(await call(mcp, "grades", { course: "42" })).toEqual([]);
});

test("grades list nodes with a result", async () => {
  const { mcp } = await withTask({ status: "Passed", fields: { Score: "5" }, comment: "" });
  const [grade] = await call(mcp, "grades");
  expect(grade).toEqual({
    course: "ATAI",
    item: "Sheet 1",
    status: "Passed",
    fields: { Score: "5" },
    comment: "",
    url: "https://lms.uzh.ch/url/RepositoryEntry/17913872528/CourseNode/3",
  });
});
