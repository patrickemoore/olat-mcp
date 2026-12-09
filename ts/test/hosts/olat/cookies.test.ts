import { expect, test } from "vitest";
import { cookieHeader, mergeCookies } from "../../../src/hosts/olat/cookies.ts";

const jar = [
  { name: "JSESSIONID", value: "old", domain: "lms.uzh.ch", path: "/" },
  { name: "other", value: "1", domain: "lms.uzh.ch", path: "/" },
];

test("the cookie header lists every cookie", () => {
  expect(cookieHeader(jar)).toBe("JSESSIONID=old; other=1");
});

test("Set-Cookie replaces, adds and removes OLAT cookies only", () => {
  const merged = mergeCookies(jar, [
    "JSESSIONID=new; Path=/; Secure; HttpOnly",
    "added=a=b; Domain=.lms.uzh.ch; Path=/auth",
    "other=; Max-Age=0",
    "tracker=x; Domain=example.com",
    "broken",
  ]);
  expect(merged).toEqual([
    { name: "JSESSIONID", value: "new", domain: "lms.uzh.ch", path: "/" },
    { name: "added", value: "a=b", domain: "lms.uzh.ch", path: "/auth" },
  ]);
});
