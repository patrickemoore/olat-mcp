import { expect, test } from "vitest";
import { ASSESSABLE } from "../../../src/client/assessment/api.ts";
import { coursePage, fixture, openClient, reply } from "../helpers.ts";

test("assessment reads steps and result", async () => {
  const { client, olat } = await openClient();
  olat.on(
    "GET",
    "/auth/RepositoryEntry/1001/CourseNode/22",
    reply(coursePage(fixture("task.html"))),
  );
  const found = await client.assessment("1001", "22");
  expect(found.steps.slice(0, 2).map((s) => s.title)).toEqual([
    "Task assignment",
    "Task submission",
  ]);
  expect(found.result?.fields["Success status"]).toBe("Passed");
  expect(ASSESSABLE.has("task")).toBe(true);
});

test("node without task", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/RepositoryEntry/1001/CourseNode/11", reply(coursePage("<p>Hi</p>")));
  expect(await client.assessment("1001", "11")).toEqual({ steps: [], result: null });
});
