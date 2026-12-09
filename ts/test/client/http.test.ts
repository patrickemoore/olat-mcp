import { expect, test } from "vitest";
import { OlatError, ReadOnlyViolationError, SessionExpiredError } from "../../src/client/errors.ts";
import type { FormEvent } from "../../src/client/events.ts";
import { OlatHttp } from "../../src/client/http.ts";
import { newSession } from "../../src/client/session.ts";
import { FakeOlat, fakeClock, fixture, reply } from "./helpers.ts";

const FORM = "<form id='ofo_2' action='/auth/x/'></form>";
const DOWNLOAD: FormEvent = {
  kind: "form",
  formId: "ofo_2",
  dispatchUri: "u",
  dispatchEvent: "2",
  params: { download: "1" },
};
const COURSES = "/auth/MyCoursesSite/0";

function mocked() {
  const olat = new FakeOlat();
  const clock = fakeClock();
  const http = new OlatHttp(newSession([]), { fetch: olat.fetch, clock, minIntervalMs: 10 });
  return { olat, http, clock };
}

test("page errors", async () => {
  const { olat, http } = mocked();
  olat.on("GET", COURSES, reply(fixture("signed_out.html")));
  await expect(http.getPage(COURSES)).rejects.toThrow(SessionExpiredError);
  olat.on("GET", COURSES, reply("", { status: 500 }));
  await expect(http.getPage(COURSES)).rejects.toThrow("HTTP 500");
  olat.on("GET", COURSES, reply(null, { status: 302, headers: { location: COURSES } }));
  await expect(http.getPage(COURSES)).rejects.toThrow(`too many redirects for ${COURSES}`);
  olat.on(
    "GET",
    COURSES,
    reply(null, { status: 302, headers: { location: "/auth/1%3A2%3Alogout/" } }),
  );
  await expect(http.getPage(COURSES)).rejects.toThrow(ReadOnlyViolationError);
});

test("a redirect without a location is the page", async () => {
  const { olat, http } = mocked();
  olat.on("GET", COURSES, reply("<p>moved</p>", { status: 302 }));
  expect(await http.getPage(`${COURSES}?x=1`)).toEqual({
    path: `${COURSES}?x=1&oow=${http.state.windowId}`,
    html: "<p>moved</p>",
  });
});

test("post event answers", async () => {
  const { olat, http } = mocked();
  olat.on("POST", "/auth/x/", reply(fixture("signed_out.html")));
  await expect(http.postEvent(FORM, DOWNLOAD)).rejects.toThrow(SessionExpiredError);
  olat.on("POST", "/auth/x/", reply("<html>oops</html>"));
  await expect(http.postEvent(FORM, DOWNLOAD)).rejects.toThrow(/AJAX/);
  olat.on("POST", "/auth/x/", reply(JSON.stringify({ cmds: [] })));
  expect(await http.postEvent(FORM, DOWNLOAD)).toEqual({ cmds: [] });
  const last = olat.calls.at(-1);
  expect(last?.headers.get("x-requested-with")).toBe("XMLHttpRequest");
  expect(last?.body).toBe("_csrf=&dispatchuri=u&dispatchevent=2&download=1");
});

test("resource errors", async () => {
  const { olat, http } = mocked();
  olat.on("GET", "/m/x", reply("missing", { status: 404 }));
  await expect(http.getResource("/m/x?a=1")).rejects.toThrow(
    new OlatError("OLAT answered HTTP 404 for /m/x"),
  );
  olat.on("GET", "/m/x", reply(null, { status: 302, headers: { location: "/m/y" } }));
  await expect(http.getResource("/m/x")).rejects.toThrow("HTTP 302");
});

test("paces every request", async () => {
  const { olat, http, clock } = mocked();
  olat.on("GET", "/m/x", reply("x", { headers: { "content-type": "text/plain" } }));
  const [a, b] = await Promise.all([http.getResource("/m/x"), http.getResource("/m/x")]);
  expect(a).toEqual({ url: "https://lms.uzh.ch/m/x", contentType: "text/plain", text: "x" });
  expect(b?.contentType).toBe("text/plain");
  expect(clock.sleeps).toEqual([10]);
  olat.on("GET", "/m/y", reply(null));
  expect((await http.getResource("/m/y")).contentType).toBe("");
});
