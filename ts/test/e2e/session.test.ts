import { expect, test } from "vitest";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, FOLDER, FORUM, PAGE } from "../support/site/data.ts";

const CALLS: [string, Record<string, unknown>][] = [
  ["list_courses", {}],
  ["course_tree", { course: COURSE }],
  ["course_tree", { course: "Algorithms" }],
  ["read_node", { course: COURSE, node: PAGE }],
  ["list_folder", { course: COURSE, node: FOLDER }],
  ["read_file", { course: COURSE, node: FOLDER, path: "sheet 1.pdf" }],
  ["forum_threads", { course: COURSE, node: FORUM }],
  ["read_thread", { course: COURSE, node: FORUM, index: 0 }],
  ["whats_new", {}],
  ["deadlines", {}],
  ["grades", { course: "Algorithms" }],
  ["changes", {}],
  ["search", { query: "sheet" }],
  ["fetch", { id: COURSE }],
];

test.each(CALLS)("the refreshed cookie is saved back (%s)", async (tool, args) => {
  const { mcp, store } = await siteClient();
  expect(store.state?.cookies.map((c) => c.value)).toEqual(["test-session"]);
  await call(mcp, tool, args);
  expect(store.state?.cookies.map((c) => c.value)).toEqual(["test-session-2"]);
});

test.each(CALLS)("an expired session asks for login (%s)", async (tool, args) => {
  const { mcp, site } = await siteClient();
  site.expire();
  await expect(call(mcp, tool, args)).rejects.toThrow("olat-mcp login");
});

test("the session expiring between calls", async () => {
  const { mcp, site } = await siteClient();
  expect(await call(mcp, "forum_threads", { course: COURSE, node: FORUM })).toBeTruthy();
  site.expire();
  await expect(call(mcp, "read_thread", { course: COURSE, node: FORUM, index: 0 })).rejects.toThrow(
    "olat-mcp login",
  );
});

test("no stored session asks for login too", async () => {
  const { mcp, store } = await siteClient();
  store.state = null;
  await expect(call(mcp, "list_courses")).rejects.toThrow("olat-mcp login");
  expect((await call(mcp, "session_status")).signed_in).toBe(false);
});
