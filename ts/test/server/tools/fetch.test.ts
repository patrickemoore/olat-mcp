import { afterEach, expect, test, vi } from "vitest";
import type { TreeNode } from "../../../src/client/index.ts";
import { call } from "../../support/mcp.ts";
import { COURSE, stubbed, TREE } from "../../support/stub-olat.ts";

const KEY = COURSE.key;
const COURSE_URL = `https://lms.uzh.ch/url/RepositoryEntry/${KEY}`;
const bytes = (text: string) => new TextEncoder().encode(text);

afterEach(() => {
  vi.restoreAllMocks();
});

test("fetch of a course returns its menu", async () => {
  const { mcp, olat } = await stubbed();
  const doc = await call(mcp, "fetch", { id: KEY });
  expect([doc.title, doc.url]).toEqual(["ATAI", COURSE_URL]);
  expect(doc.text).toBe("- ATAI (course, node 1)\n  - Materials (folder, node 2)");
  expect(doc.metadata).toEqual({ kind: "course", course: KEY });
  expect(olat.calls).toEqual([["courseTree", [KEY]]]);
});

test("fetch of a page", async () => {
  const { mcp, olat } = await stubbed();
  expect(await call(mcp, "fetch", { id: `${KEY}/2` })).toEqual({
    id: `${KEY}/2`,
    title: "Materials (ATAI)",
    text: "# Welcome",
    url: `${COURSE_URL}/CourseNode/2`,
    metadata: { kind: "node", course: KEY, node: "2" },
  });
  expect(olat.names).toEqual(["courseTree", "readNode"]);
  expect((await call(mcp, "fetch", { id: `${KEY}/99` })).title).toBe("Welcome");
});

test("fetch of a folder lists its files", async () => {
  const { mcp, olat } = await stubbed();
  olat.answers.readNode = { title: "Materials", markdown: "", embedded: [], isFolder: true };
  const doc = await call(mcp, "fetch", { id: `${KEY}/2` });
  expect(doc.text).toBe("## Files\n\n- Slides/\n- a.pdf (PDF, 1 MB)");
  expect(olat.names).toEqual(["courseTree", "readNode", "listFolder"]);
});

test("fetch refuses ids search never gave", async () => {
  const { mcp } = await stubbed();
  await expect(call(mcp, "fetch", { id: "../../admin" })).rejects.toThrow("not a document id");
});

test("fetch of a file and a thread", async () => {
  const { mcp, olat } = await stubbed();
  olat.answers.readFile = { name: "w.txt", data: bytes("hello\n\nthere") };
  const doc = await call(mcp, "fetch", { id: `${KEY}/2/file/w.txt` });
  expect([doc.title, doc.text]).toEqual(["w.txt", "hello\n\nthere"]);
  expect(doc.metadata).toEqual({ course: KEY, node: "2", kind: "file", path: "w.txt", parts: "1" });
  const thread = await call(mcp, "fetch", { id: `${KEY}/4/thread/0` });
  expect([thread.title, thread.text]).toEqual(["Exam?", "### Exam?\n\nA, 1.12.2026\n\n> When?"]);
  expect(thread.metadata.kind).toBe("thread");
  olat.answers.readThread = { url: "u", posts: [] };
  expect((await call(mcp, "fetch", { id: `${KEY}/4/thread/1` })).title).toBe("Thread");
});

test("fetch of a document node", async () => {
  const { mcp, olat } = await stubbed();
  const vocab: TreeNode = {
    id: "5",
    title: "Vocab",
    type: "document",
    depth: 1,
    parentId: "1",
    hasChildren: false,
  };
  olat.answers.courseTree = [...TREE, vocab];
  olat.answers.readDocument = { name: "v.txt", data: bytes("casa") };
  const doc = await call(mcp, "fetch", { id: `${KEY}/5` });
  expect([doc.title, doc.text]).toEqual(["v.txt", "casa"]);
  expect(doc.metadata).toEqual({ kind: "document", course: KEY, node: "5", parts: "1" });
});

test("fetch of an empty course keeps the key as title", async () => {
  const { mcp, olat } = await stubbed();
  olat.answers.courseTree = [];
  expect((await call(mcp, "fetch", { id: KEY })).title).toBe(KEY);
});
