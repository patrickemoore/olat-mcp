import { expect, test } from "vitest";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, FORUM } from "../support/site/data.ts";

const WELCOME = {
  title: "Welcome to OLAT!",
  link: "https://lms.uzh.ch/",
  published: null,
  text: "",
};
const NEW_FILE = {
  title: "New file in Materials",
  link: `https://lms.uzh.ch/url/RepositoryEntry/${COURSE}/CourseNode/13`,
  published: "2026-12-08T10:00:00+00:00",
  text: "sheet 2.pdf was added",
};

test("forum_threads", async () => {
  const { mcp } = await siteClient();
  const threads = await call(mcp, "forum_threads", { course: "Algorithms", node: FORUM });
  expect(
    threads.map((t: Record<string, unknown>) => [t.index, t.title, t.posts, t.unread]),
  ).toEqual([
    [0, "Exam dates", 2, 2],
    [1, "Study group", 1, 0],
  ]);
  expect(threads[1].author).toBe("Example, Ada");
  expect(Object.keys(threads[0]).sort()).toEqual([
    "author",
    "index",
    "last_modified",
    "posts",
    "title",
    "unread",
  ]);
});

test("read_thread", async () => {
  const { mcp } = await siteClient();
  const thread = await call(mcp, "read_thread", { course: COURSE, node: FORUM, index: 0 });
  expect(thread.url).toMatch(
    new RegExp(`/RepositoryEntry/${COURSE}/CourseNode/${FORUM}/Message/501$`),
  );
  expect(thread.posts.map((p: { title: string }) => p.title)).toEqual([
    "Exam dates",
    "Re: Exam dates",
  ]);
  expect(thread.posts[0].markdown).toBe("The exam is on **15 January**.");
  const other = await call(mcp, "read_thread", { course: COURSE, node: FORUM, index: 1 });
  expect(other.posts[0]).toMatchObject({ author: "Example, Ada", date: "12/8/2026, 1:36 PM" });
  await expect(
    call(mcp, "read_thread", { course: COURSE, node: FORUM, index: 2 }),
  ).rejects.toThrow();
});

test("whats_new finds the feed once", async () => {
  const { mcp, site } = await siteClient();
  expect(await call(mcp, "whats_new")).toEqual([NEW_FILE, WELCOME]);
  expect(await call(mcp, "whats_new")).toEqual([NEW_FILE, WELCOME]);
  expect(site.requests.filter((r) => r === "POST /auth/7:1:2:2:1/")).toHaveLength(1);
});

test.each([
  ["2026-12-08T10:00:00Z", [NEW_FILE, WELCOME]],
  ["2026-12-08T10:00:01+00:00", [WELCOME]],
  ["2026-12-08T11:00:00+02:00", [NEW_FILE, WELCOME]],
  ["2026-12-09T00:00:00", [WELCOME]],
  ["2026-12-08", [NEW_FILE, WELCOME]],
])("whats_new since %s", async (since, expected) => {
  const { mcp } = await siteClient();
  expect(await call(mcp, "whats_new", { since })).toEqual(expected);
});
