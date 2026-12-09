import { expect, test } from "vitest";
import { NotFoundError } from "../../../src/client/index.ts";
import { BASE, commands, coursePage, fixture, openClient, reply } from "../helpers.ts";

const FORUM = "/auth/RepositoryEntry/1001/CourseNode/14";
const POST = "/auth/1%3A2%3A5%3Aofo_300%3Afid/";

test("forum", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", FORUM, reply(coursePage(fixture("forum.html"))));
  const message = `${BASE}/auth/RepositoryEntry/1001/Message/5`;
  olat.on("POST", POST, commands(fixture("thread.html"), undefined, { businessPath: message }));
  const threads = await client.forumThreads("1001", "14");
  expect(threads.map((t) => t.title)).toEqual(["Exam dates", "Locked thread"]);
  const thread = await client.readThread("1001", "14", 0);
  expect(thread.url).toBe(message);
  expect(thread.posts.map((p) => p.author)).toEqual(["Example, Tutor", "Example, Student"]);
  for (const index of [1, 2, -1]) {
    await expect(client.readThread("1001", "14", index)).rejects.toThrow(NotFoundError);
  }
});

test("a thread without a business path links to the forum", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", FORUM, reply(coursePage(fixture("forum.html"))));
  olat.on("POST", POST, commands(fixture("thread.html")));
  const thread = await client.readThread("1001", "14", 0);
  expect(thread.url).toBe(`${BASE}/url/RepositoryEntry/1001/CourseNode/14`);
});
