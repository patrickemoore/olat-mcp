/** The canned data the stub OLAT client answers with. */
import type { Course, FolderEntry, ForumThread, TreeNode } from "../../src/client/index.ts";

export const COURSE: Course = {
  key: "17913872528",
  title: "Advanced Topics in AI",
  reference: "ATAI HS26",
  semester: "HS26",
};
const node = (id: string, title: string, type: string, depth: number): TreeNode => ({
  id,
  title,
  type,
  depth,
  parentId: depth ? "1" : null,
  hasChildren: !depth,
});
export const TREE = [node("1", "ATAI", "course", 0), node("2", "Materials", "folder", 1)];
const entry = (name: string, isFolder: boolean, type = "", size = ""): FolderEntry => ({
  name,
  isFolder,
  type,
  size,
  createdBy: "T",
  download: null,
});
const THREADS: ForumThread[] = [
  {
    index: 0,
    title: "Exam?",
    author: "A",
    lastModified: "1.12.2026",
    posts: 3,
    unread: 1,
    openEvent: null,
  },
];
export const answers = (): Record<string, unknown> => ({
  listCourses: [COURSE],
  findCourse: COURSE,
  courseTree: TREE,
  readNode: { title: "Welcome", markdown: "# Welcome", embedded: [], isFolder: false },
  listFolder: [entry("Slides", true, "Folder"), entry("a.pdf", false, "PDF", "1 MB")],
  forumThreads: THREADS,
  readThread: {
    url: "https://lms.uzh.ch/x",
    posts: [{ title: "Exam?", author: "A", date: "1.12.2026", markdown: "When?" }],
  },
  findNewsFeedUrl: "https://lms.uzh.ch/rss/personal/someone/token/olat.rss",
  news: [
    { title: "old", link: "l1", published: new Date("2026-11-01T00:00:00Z"), text: "x" },
    { title: "new", link: "l2", published: new Date("2026-12-08T00:00:00Z"), text: "y" },
    { title: "undated", link: "l3", published: null, text: "z" },
  ],
  keepAlive: true,
  close: undefined,
});
