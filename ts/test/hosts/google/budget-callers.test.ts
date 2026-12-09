import { expect, test } from "vitest";
import { APP, auth, post, push, setup } from "../../support/budget.ts";
import { KEEPALIVE } from "../../support/google.ts";

test.each([
  [undefined, 401],
  ["Basic abc", 401],
  ["Bearer not-a-jwt", 403],
  [{ email: "someone@example.com" }, 403],
  [{ email: KEEPALIVE }, 403],
  [{ email_verified: false }, 403],
  [{ iss: "https://evil.example" }, 403],
  [{ aud: "https://elsewhere.example" }, 403],
])("other callers are refused (%o)", async (caller, status) => {
  const { google, route } = setup();
  const authorization = typeof caller === "object" ? await auth(caller) : caller;
  expect((await route(post(push(9), authorization), APP))?.status).toBe(status);
  expect(google.requests).toEqual([]);
});
