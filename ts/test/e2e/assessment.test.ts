import { expect, test } from "vitest";
import { nodeUrl } from "../../src/client/index.ts";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, TASK } from "../support/site/data.ts";

const ALGORITHMS = "26HS Example Course on Algorithms (L+E)";
const TASK_URL = nodeUrl(COURSE, TASK);
const SUBMISSION = {
  course: ALGORITHMS,
  item: "Submission",
  step: "Task submission",
  status: "Open",
  due: "2099-01-15T14:00:00+01:00",
  due_text: "1 day | Ends at Thursday, 1/15/2099, 2:00 PM",
  note: "Extended submission",
  url: TASK_URL,
};

test("deadlines across courses", async () => {
  const { mcp, site } = await siteClient();
  expect(await call(mcp, "deadlines")).toEqual([SUBMISSION]);
  expect(site.requests).toContain(`GET /auth/RepositoryEntry/${COURSE}/CourseNode/${TASK}`);
  expect(site.unexpected).toEqual([]);
});

test("deadlines including past ones", async () => {
  const { mcp } = await siteClient();
  const found = await call(mcp, "deadlines", { course: "Algorithms", include_past: true });
  expect(found.map((d: { step: string; due: string }) => [d.step, d.due])).toEqual([
    ["Task assignment", "2020-11-13T23:59:00+01:00"],
    ["Task submission", "2099-01-15T14:00:00+01:00"],
  ]);
});

test("a course without tasks", async () => {
  const { mcp } = await siteClient();
  expect(await call(mcp, "deadlines", { course: "Example Studies" })).toEqual([]);
  expect(await call(mcp, "grades", { course: "Example Studies" })).toEqual([]);
});

test("grades", async () => {
  const { mcp } = await siteClient();
  expect(await call(mcp, "grades")).toEqual([
    {
      course: ALGORITHMS,
      item: "Submission",
      status: "Assessed",
      fields: { "Success status": "Passed", Attempts: "2" },
      comment: "- Clear write-up\n- Tests pass\nGrade: 5.5",
      url: TASK_URL,
    },
  ]);
});

test("session_status", async () => {
  const { mcp, site } = await siteClient();
  const status = await call(mcp, "session_status");
  expect([status.signed_in, status.signed_in_at]).toEqual([true, null]);
  site.expire();
  const gone = await call(mcp, "session_status");
  expect(gone.signed_in).toBe(false);
  expect(gone.message).toContain("olat-mcp login");
});
