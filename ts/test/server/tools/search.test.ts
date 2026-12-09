import { afterEach, expect, test, vi } from "vitest";
import type { TreeNode } from "../../../src/client/index.ts";
import { call } from "../../support/mcp.ts";
import { COURSE, stubbed, TREE } from "../../support/stub-olat.ts";

const KEY = COURSE.key;
const COURSE_URL = `https://lms.uzh.ch/url/RepositoryEntry/${KEY}`;
const leaf = (id: string, title: string, type: string): TreeNode => ({
  id,
  title,
  type,
  depth: 1,
  parentId: "1",
  hasChildren: false,
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("search ranks by matching words", async () => {
  const { mcp, olat } = await stubbed();
  const hits = (await call(mcp, "search", { query: "ATAI materials" })).results;
  expect(hits[0]).toEqual({
    id: `${KEY}/2`,
    title: "Materials (Advanced Topics in AI)",
    url: `${COURSE_URL}/CourseNode/2`,
  });
  expect(hits.map((h: { id: string }) => h.id)).toEqual([`${KEY}/2`, KEY]);
  expect(olat.names.slice(0, 3)).toEqual(["listCourses", "courseTree", "listFolder"]);
});

test("search without real words asks OLAT nothing", async () => {
  const { mcp, olat } = await stubbed();
  expect(await call(mcp, "search", { query: "what is the" })).toEqual({ results: [] });
  expect(olat.calls).toEqual([]);
  expect(await call(mcp, "search", { query: "nothing-like-this" })).toEqual({ results: [] });
});

async function indexed() {
  const stub = await stubbed();
  stub.olat.answers.courseTree = [...TREE, leaf("3", "Info", "page"), leaf("4", "Q&A", "forum")];
  stub.olat.answers.listFolder = [
    {
      name: "week 3 sheet.pdf",
      isFolder: false,
      type: "",
      size: "",
      createdBy: "",
      download: null,
    },
  ];
  stub.olat.answers.readNode = {
    title: "Info",
    markdown: "The exam is oral.",
    embedded: [],
    isFolder: false,
  };
  return stub;
}

test.each([
  ["sheet 3", `${KEY}/2/file/week 3 sheet.pdf`],
  ["oral exam", `${KEY}/3`],
  ["exam?", `${KEY}/4/thread/0`],
])("search finds files, pages and threads (%s)", async (query, first) => {
  const { mcp } = await indexed();
  expect((await call(mcp, "search", { query })).results[0].id).toBe(first);
});
