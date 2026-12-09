import { expect, test } from "vitest";
import { cookieHeader, storeCookies } from "../../src/client/cookies.ts";
import { type Cookie, cookie } from "../../src/client/session.ts";

const setting = (...lines: string[]): Headers => {
  const headers = new Headers();
  for (const line of lines) {
    headers.append("set-cookie", line);
  }
  return headers;
};

test("sends the cookies whose path and domain match", () => {
  const jar = [
    cookie("a", "1"),
    cookie("b", "2", "lms.uzh.ch", "/auth"),
    cookie("c", "3", "uzh.ch"),
    cookie("d", "4", "eduid.ch"),
    cookie("e", "5", "lms.uzh.ch", "/au"),
  ];
  expect(cookieHeader(jar, "/auth/x")).toBe("a=1; b=2; c=3");
  expect(cookieHeader(jar, "/auth")).toBe("a=1; b=2; c=3");
  expect(cookieHeader(jar, "/m/x")).toBe("a=1; c=3");
  expect(cookieHeader([], "/")).toBeNull();
});

test("stores, replaces and deletes cookies", () => {
  const jar: Cookie[] = [cookie("JSESSIONID", "old"), cookie("gone", "x"), cookie("keep", "y")];
  const headers = setting(
    "JSESSIONID=new; Path=/; HttpOnly; Secure",
    "gone=; Max-Age=0; Path=/",
    "keep=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=soon",
    "fresh=1; Domain=.lms.uzh.ch",
    "scoped=2; Path=relative",
    "=nameless",
    "later=3; Expires=Thu, 01 Jan 2099 00:00:00 GMT",
  );
  storeCookies(jar, headers, "/auth/MyCoursesSite/0", Date.now());
  expect(jar).toEqual([
    cookie("JSESSIONID", "new"),
    cookie("fresh", "1", "lms.uzh.ch", "/auth/MyCoursesSite"),
    cookie("scoped", "2", "lms.uzh.ch", "/auth/MyCoursesSite"),
    cookie("later", "3", "lms.uzh.ch", "/auth/MyCoursesSite"),
  ]);
  storeCookies(jar, setting("top=1"), "/x", Date.now());
  expect(jar.at(-1)).toEqual(cookie("top", "1"));
});
