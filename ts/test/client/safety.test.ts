import { expect, test } from "vitest";
import { OlatError, ReadOnlyViolationError, SessionExpiredError } from "../../src/client/errors.ts";
import { checkSafeGet, isSignedOut, pageHtml, reloadTarget } from "../../src/client/safety.ts";
import { fixture } from "./helpers.ts";

test.each([
  "/auth/RepositoryEntry/1/CourseNode/2",
  "https://lms.uzh.ch/m/abc/file.pdf",
  "/rss/personal/a/b/olat.rss",
  "/auth/MyCoursesSite/0?oow=1",
])("%s is safe", (url) => {
  expect(checkSafeGet(url)).toMatch(/^\//);
});

test.each([
  "/auth/1%3A1%3A123%3A2%3A0%3Acid%3Alogout/",
  "/auth/9:1:1:2:1/",
  "/dmz/",
  "/restapi/api/version",
  "https://evil.example/auth/RepositoryEntry/1",
  "https://user@lms.uzh.ch/auth/RepositoryEntry/1",
  "/m/../auth/1%3A2/",
])("%s is refused", (url) => {
  expect(() => checkSafeGet(url)).toThrow(ReadOnlyViolationError);
});

test("keeps the query", () => {
  expect(checkSafeGet("https://lms.uzh.ch/auth/MyCoursesSite/0?oow=1#top")).toBe(
    "/auth/MyCoursesSite/0?oow=1",
  );
});

test("signed-out pages", () => {
  expect(isSignedOut(fixture("signed_out.html"))).toBe(true);
  expect(isSignedOut("<body class=o_dmz>")).toBe(true);
  expect(isSignedOut("<body data-class='o_dmz' class='o_body'>")).toBe(false);
  expect(isSignedOut("<p>no body</p>")).toBe(false);
  expect(() => pageHtml(200, "/auth/x", fixture("signed_out.html"))).toThrow(SessionExpiredError);
  expect(() => pageHtml(500, "/auth/x?oow=1", "")).toThrow(
    new OlatError("OLAT answered HTTP 500 for /auth/x"),
  );
});

test("reload page", () => {
  expect(reloadTarget(fixture("reload.html"))).toBe("https://lms.uzh.ch/auth/MyCoursesSite/0?oow=");
  expect(reloadTarget(fixture("courses.html"))).toBeNull();
});
