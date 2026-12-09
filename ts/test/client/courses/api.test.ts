import { expect, test } from "vitest";
import {
  NotFoundError,
  OlatClient,
  OlatError,
  SessionExpiredError,
} from "../../../src/client/index.ts";
import { commands, fixture, memorySource, openClient, reply } from "../helpers.ts";

const COURSES = "/auth/MyCoursesSite/0";
const TAB = "/auth/1%3A2%3A3%3Aofo_100%3Afid/";
const FINISHED =
  '<div class="o_repo_entry_list_item"><h3><a href="/auth/RepositoryEntry/999">Old</a>' +
  '</h3></div><div class="o_repo_entry_list_item"><h3>' +
  '<a href="/auth/RepositoryEntry/1001">Dup</a></h3></div>';

test("needs a session", async () => {
  await expect(OlatClient.open(memorySource(null))).rejects.toThrow(SessionExpiredError);
});

test("follows the reload page and keeps cookies", async () => {
  const { client, olat, source } = await openClient();
  olat.on(
    "GET",
    COURSES,
    reply(null, { status: 302, headers: { location: COURSES } }),
    reply(fixture("reload.html")),
    reply(fixture("courses.html"), { headers: { "set-cookie": "n=v" } }),
  );
  expect((await client.listCourses()).map((c) => c.key)).toEqual(["1001", "1002"]);
  const [first] = olat.calls;
  expect(first?.url.searchParams.get("oow")).toBe("77");
  expect(first?.headers.get("cookie")).toContain("JSESSIONID=abc");
  expect(first?.headers.get("user-agent")).toContain("olat-mcp");
  expect(olat.calls.map((c) => c.url.search)).toEqual(["?oow=77", "?oow=77", "?oow=77"]);
  await client.close();
  expect(source.state?.cookies.map((c) => c.name)).toEqual(["JSESSIONID", "n"]);
});

test("finished courses", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", COURSES, reply(fixture("courses.html")));
  olat.on("POST", TAB, commands(FINISHED));
  const courses = await client.listCourses({ includeFinished: true });
  expect(courses.map((c) => c.key)).toEqual(["1001", "1002", "999"]);
  const body = olat.to("POST", TAB)[0]?.body ?? "";
  expect(body).toContain("tab=Closed");
  expect(body).toContain("_csrf=csrf-courses");
});

test("find course", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", COURSES, reply(fixture("courses.html")));
  olat.on("POST", TAB, commands());
  expect((await client.findCourse("algorithms example")).key).toBe("1001");
  expect((await client.findCourse("1002")).key).toBe("1002");
  await expect(client.findCourse("26HS")).rejects.toThrow(NotFoundError);
  await expect(client.findCourse("26HS")).rejects.toThrow(/^2 courses match '26HS': 26HS Example/);
  await expect(client.findCourse("nothing")).rejects.toThrow("0 courses match 'nothing': ");
});

test("missing tab", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", COURSES, reply("<html><body></body></html>"));
  await expect(client.listCourses({ includeFinished: true })).rejects.toThrow(OlatError);
  await expect(client.listCourses({ includeFinished: true })).rejects.toThrow(
    "course list tab 'Closed' not found",
  );
});

test("keep alive", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", COURSES, reply(fixture("courses.html")));
  expect(await client.keepAlive()).toBe(true);
  olat.on("GET", COURSES, reply(fixture("signed_out.html")));
  expect(await client.keepAlive()).toBe(false);
  olat.on("GET", COURSES, reply("", { status: 500 }));
  await expect(client.keepAlive()).rejects.toThrow("HTTP 500");
});
