import { expect, test } from "vitest";
import { NotFoundError, nodeUrl, ValueError } from "../../../src/client/index.ts";
import { coursePage, fixture, openClient, reply } from "../helpers.ts";

const PAGE =
  "<p>Intro</p><iframe src='/m/abc/page.html'></iframe>" +
  "<iframe src='/m/abc/file.pdf'></iframe><iframe src='https://video.example/x'></iframe>";

test("node url", () => {
  expect(nodeUrl("1", "2")).toBe("https://lms.uzh.ch/url/RepositoryEntry/1/CourseNode/2");
});

test("tree expands collapsed nodes", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/RepositoryEntry/1001", reply(coursePage()));
  olat.on("GET", "/auth/RepositoryEntry/1001/CourseNode/12", reply(coursePage("", true)));
  const nodes = await client.courseTree("1001");
  expect(nodes.map((n) => n.id)).toEqual(["10", "11", "12", "21", "22", "13", "14"]);
});

test("tree gives up on an empty branch", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/RepositoryEntry/1001", reply(coursePage()));
  olat.on("GET", "/auth/RepositoryEntry/1001/CourseNode/12", reply(coursePage()));
  const nodes = await client.courseTree("1001");
  expect(nodes.map((n) => n.id)).toEqual(["10", "11", "12", "13", "14"]);
  expect(olat.to("GET", "/auth/RepositoryEntry/1001/CourseNode/12")).toHaveLength(1);
});

test("tree not found", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/RepositoryEntry/5", reply("<html><body>no</body></html>"));
  await expect(client.courseTree("5")).rejects.toThrow(NotFoundError);
});

test("read node inlines a single page", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/RepositoryEntry/1001/CourseNode/11", reply(coursePage(PAGE)));
  olat.on(
    "GET",
    "/m/abc/page.html",
    reply(fixture("page.html"), { headers: { "content-type": "text/html" } }),
  );
  olat.on("GET", "/m/abc/file.pdf", reply("%PDF", { headers: { "content-type": "x/pdf" } }));
  const content = await client.readNode("1001", "11");
  expect(content.markdown.startsWith("Intro\n\n# Welcome")).toBe(true);
  expect(content.markdown).toContain("(https://lms.uzh.ch/m/abc/slides/intro.pdf)");
});

test("ids must be numbers", async () => {
  const { client } = await openClient();
  await expect(client.readNode("1001", "1%3A2")).rejects.toThrow(ValueError);
  await expect(client.readNode("x", "1")).rejects.toThrow("course and node ids are numbers");
});
