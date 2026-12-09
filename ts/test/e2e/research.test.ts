import { expect, test } from "vitest";
import { call, siteClient } from "../support/mcp.ts";
import { COURSE, FOLDER, FORUM, PAGE } from "../support/site/data.ts";

test("search, then fetch", async () => {
  const { mcp, site } = await siteClient();
  const found = await call(mcp, "search", { query: "Which algorithms materials?" });
  const again = await call(mcp, "search", { query: "algorithms forum" });
  const folder = await call(mcp, "fetch", { id: `${COURSE}/${FOLDER}` });
  const page = await call(mcp, "fetch", { id: `${COURSE}/${PAGE}` });
  expect(found.results.map((h: { id: string }) => h.id)).toEqual([`${COURSE}/${FOLDER}`, COURSE]);
  expect(found.results[0].url).toMatch(
    new RegExp(`/RepositoryEntry/${COURSE}/CourseNode/${FOLDER}$`),
  );
  expect(again.results[0].title).toBe("Forum (26HS Example Course on Algorithms (L+E))");
  // Menus are kept between calls: each course menu was loaded once for all four calls.
  expect(site.requests.filter((r) => r === `GET /auth/RepositoryEntry/${COURSE}`)).toHaveLength(1);
  expect(folder.text).toMatch(/^## Files\n\n- Slides\/\n- sheet 1\.pdf \(pdf, 1\.2 MB\)/);
  expect(page.title).toBe("Course Information (26HS Example Course on Algorithms (L+E))");
  expect(page.text).toContain("This course covers **graphs**");
});

test("search finds a file in a subfolder and fetch reads it", async () => {
  const { mcp } = await siteClient();
  const hits = (await call(mcp, "search", { query: "intro slides" })).results;
  expect(hits[0].id).toBe(`${COURSE}/${FOLDER}/file/Slides/intro.pdf`);
  expect(hits[0].title).toMatch(/^Slides\/intro\.pdf in /);
  const doc = await call(mcp, "fetch", { id: hits[0].id });
  expect(doc.text).toBe("## Page 1\n\nIntroduction slides");
  expect(doc.metadata.kind).toBe("file");
});

test("search finds page text and forum threads", async () => {
  const { mcp } = await siteClient();
  expect((await call(mcp, "search", { query: "graphs" })).results[0].id).toBe(`${COURSE}/${PAGE}`);
  const exam = (await call(mcp, "search", { query: "exam dates" })).results;
  expect(exam[0].id).toBe(`${COURSE}/${FORUM}/thread/0`);
  const thread = await call(mcp, "fetch", { id: exam[0].id });
  expect(thread.metadata).toEqual({ course: COURSE, node: FORUM, kind: "thread", thread: "0" });
  expect(thread.text).toMatch(/^### /);
});

test("the index is built once", async () => {
  const { mcp, site } = await siteClient();
  for (const query of ["graphs", "sheet", "exam"]) {
    await call(mcp, "search", { query });
  }
  const folderRoot = `GET /auth/RepositoryEntry/${COURSE}/CourseNode/${FOLDER}`;
  expect(site.requests.filter((r) => r === folderRoot)).toHaveLength(1);
});
