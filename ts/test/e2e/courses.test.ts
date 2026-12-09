import { afterEach, expect, test } from "vitest";
import { nodeUrl } from "../../src/client/index.ts";
import { call, siteClient } from "../support/mcp.ts";
import {
  COURSE,
  FINISHED_COURSE,
  OTHER_COURSE,
  PAGE,
  PROJECT,
  ROOT,
} from "../support/site/data.ts";
import type { FakeSite } from "../support/site/index.ts";

const TOOLS = [
  "changes",
  "course_tree",
  "deadlines",
  "fetch",
  "forum_threads",
  "grades",
  "list_courses",
  "list_folder",
  "read_file",
  "read_node",
  "read_thread",
  "search",
  "session_status",
  "whats_new",
];
const ALGORITHMS = "26HS Example Course on Algorithms (L+E)";
let site: FakeSite | undefined;

afterEach(() => {
  expect(site?.unexpected ?? []).toEqual([]);
});

async function open() {
  const wired = await siteClient();
  site = wired.site;
  return wired;
}

test("every tool is listed read-only", async () => {
  const { mcp } = await open();
  const { tools } = await mcp.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual(TOOLS);
  for (const tool of tools) {
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  }
});

test("list_courses", async () => {
  const { mcp } = await open();
  const current = await call(mcp, "list_courses");
  expect(current.map((c: { key: string }) => c.key)).toEqual([COURSE, OTHER_COURSE]);
  expect(current[0]).toEqual({
    key: COURSE,
    title: ALGORITHMS,
    reference: "03VU00TEST01",
    semester: "HS 2026",
    url: `https://lms.uzh.ch/url/RepositoryEntry/${COURSE}`,
  });
  const every = await call(mcp, "list_courses", { include_finished: true });
  expect([every[2].key, every[2].semester]).toEqual([FINISHED_COURSE, "FS 2025"]);
});

test.each([COURSE, "Algorithms", "  example algorithms  "])(
  "course_tree by key or title (%s)",
  async (course) => {
    const { mcp, site } = await open();
    const nodes = await call(mcp, "course_tree", { course });
    const ids = [ROOT, PAGE, PROJECT, "21", "22", "13", "14"];
    expect(nodes.map((n: { id: string }) => n.id)).toEqual(ids);
    const types = nodes.slice(0, 3).map((n: { type: string }) => n.type);
    expect(types).toEqual(["course", "page", "structure"]);
    expect(nodes[3]).toEqual({
      id: "21",
      title: nodes[3].title,
      type: "page",
      depth: nodes[2].depth + 1,
      parent_id: PROJECT,
      url: nodeUrl(COURSE, "21"),
    });
    expect(site.requests).toContain(`GET /auth/RepositoryEntry/${COURSE}/CourseNode/${PROJECT}`);
  },
);

test("read_node inlines the iframe page", async () => {
  const { mcp } = await open();
  const page = await call(mcp, "read_node", { course: "Algorithms", node: PAGE });
  expect(page.title).toBe(ALGORITHMS);
  expect(page.markdown).toMatch(/^Intro\n\n# Welcome/);
  expect(page.markdown).toContain("(https://lms.uzh.ch/m/0a1b2c3d/slides/intro.pdf)");
  expect(page.url).toBe(nodeUrl(COURSE, PAGE));
  expect(Object.keys(page).sort()).toEqual(["markdown", "title", "url"]);
});
