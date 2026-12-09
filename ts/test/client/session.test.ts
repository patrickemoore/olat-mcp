import { expect, test } from "vitest";
import { ValueError } from "../../src/client/errors.ts";
import { cookie, newSession, sessionFromBrowserCookies } from "../../src/client/session.ts";
import { sessionFromJson, sessionToJson } from "../../src/client/session-json.ts";

test("round trip", () => {
  const state = newSession([cookie("JSESSIONID", "abc")]);
  expect(sessionFromJson(sessionToJson(state))).toEqual(state);
  expect(state.windowId).toMatch(/^1\d{9}$/);
});

test("reads what the Python package writes", () => {
  const python =
    '{"cookies": [{"name": "JSESSIONID", "value": "abc", "domain": "lms.uzh.ch", "path": "/"}], ' +
    '"window_id": "77", "signed_in_at": null}';
  expect(sessionFromJson(python)).toEqual(newSession([cookie("JSESSIONID", "abc")], "77"));
  const minimal = sessionFromJson('{"cookies": [{"name": "a", "value": "b"}]}');
  expect(minimal.cookies).toEqual([cookie("a", "b")]);
  expect(minimal.signedInAt).toBeNull();
});

test.each([
  "not json",
  "[]",
  "{}",
  '{"cookies": {}}',
  '{"cookies": [], "extra": 1}',
  '{"cookies": [], "window_id": 7}',
  '{"cookies": [], "signed_in_at": 7}',
  '{"cookies": [1]}',
  '{"cookies": [{"name": "a"}]}',
  '{"cookies": [{"name": "a", "value": "b", "secure": true}]}',
])("refuses %s", (data) => {
  expect(() => sessionFromJson(data)).toThrow(ValueError);
});

test("from browser cookies keeps only OLAT's", () => {
  const state = sessionFromBrowserCookies(
    [
      { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" },
      { name: "_shibsession", value: "e", domain: ".eduid.ch", path: "/" },
      { name: "x", value: "y", domain: ".lms.uzh.ch", path: "/auth" },
      { name: "z", value: "y" },
    ],
    new Date("2026-12-09T10:00:00.123Z"),
  );
  expect(state.cookies).toEqual([
    cookie("JSESSIONID", "s"),
    cookie("x", "y", "lms.uzh.ch", "/auth"),
  ]);
  expect(state.signedInAt).toBe("2026-12-09T10:00:00+00:00");
  expect(sessionFromJson(sessionToJson(state)).signedInAt).toBe(state.signedInAt);
  expect(sessionFromBrowserCookies([]).signedInAt).toMatch(/\+00:00$/);
});
