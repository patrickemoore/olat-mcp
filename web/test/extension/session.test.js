import assert from "node:assert/strict";
import { test } from "node:test";

import { isOlatPage, sessionFrom } from "../../extension/lib/session.js";

test("only lms.uzh.ch cookies go into the session", () => {
  const cookies = [
    { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" },
    { name: "lb", value: "x", domain: ".lms.uzh.ch", path: "/" },
    { name: "edu", value: "secret", domain: "login.eduid.ch", path: "/" },
    { name: "sub", value: "y", domain: "other.lms.uzh.ch", path: "/" },
  ];
  const session = sessionFrom(cookies, new Date("2026-12-09T15:00:00.123Z"), () => 0.5);
  assert.deepEqual(session.cookies, [
    { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" },
    { name: "lb", value: "x", domain: "lms.uzh.ch", path: "/" },
  ]);
  assert.equal(session.window_id, "1500000000");
  assert.equal(session.signed_in_at, "2026-12-09T15:00:00");
  assert.match(sessionFrom([]).window_id, /^\d{10}$/);
});

test("signed-in OLAT pages", () => {
  assert.equal(isOlatPage("https://lms.uzh.ch/auth/RepositoryEntry/1"), true);
  assert.equal(isOlatPage("https://lms.uzh.ch/dmz/"), false);
  assert.equal(isOlatPage("https://evil.test/https://lms.uzh.ch/auth/"), false);
  assert.equal(isOlatPage(undefined), false);
});
