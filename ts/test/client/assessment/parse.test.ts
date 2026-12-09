import { expect, test } from "vitest";
import { parseResult, parseSteps } from "../../../src/client/assessment/parse.ts";
import { coursePage, fixture } from "../helpers.ts";

const TASK = coursePage(fixture("task.html"));

test("steps with deadlines", () => {
  expect(parseSteps(TASK)).toEqual([
    {
      title: "Task assignment",
      status: "Done",
      dueText: "Closed | 11/13/2020, 11:59 PM",
      due: new Date("2020-11-13T23:59:00+01:00"),
      note: "",
    },
    {
      title: "Task submission",
      status: "Open",
      dueText: "1 day | Ends at Thursday, 1/15/2099, 2:00 PM",
      due: new Date("2099-01-15T14:00:00+01:00"),
      note: "Extended submission",
    },
    { title: "Return and feedback", status: "Not available", dueText: "", due: null, note: "" },
    { title: "Grading", status: "Done", dueText: "", due: null, note: "" },
  ]);
});

test("result with comment", () => {
  expect(parseResult(TASK)).toEqual({
    status: "Assessed",
    fields: { "Success status": "Passed", Attempts: "2" },
    comment: "- Clear write-up\n- Tests pass\nGrade: 5.5",
  });
});

test("pages without a task", () => {
  const page = coursePage("<p>Just text.</p>");
  expect(parseSteps(page)).toEqual([]);
  expect(parseResult(page)).toBeNull();
  expect(parseResult("<html></html>")).toBeNull();
});

test("summer time", () => {
  const page = coursePage(fixture("task.html").replace("11/13/2020", "6/1/2020"));
  expect(parseSteps(page)[0]?.due).toEqual(new Date("2020-06-01T23:59:00+02:00"));
});
