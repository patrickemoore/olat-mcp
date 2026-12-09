import { expect, test } from "vitest";
import { SignInError, verify } from "../../../src/client/auth/verify.ts";
import { cookie, newSession } from "../../../src/client/session.ts";
import { FakeOlat, reply } from "../helpers.ts";

const STATE = newSession([cookie("JSESSIONID", "abc")], "7");
const COURSES = "/auth/MyCoursesSite/0";

function fake(...replies: Parameters<FakeOlat["on"]>[2][]) {
  const olat = new FakeOlat().on("GET", COURSES, ...replies);
  return { fetch: olat.fetch, minIntervalMs: 0 };
}

test("verify returns refreshed cookies", async () => {
  const options = fake(
    reply("<body class='o_body'></body>", { headers: { "set-cookie": "JSESSIONID=new; Path=/" } }),
  );
  const state = await verify(STATE, options);
  expect(state.cookies.map((c) => [c.name, c.value])).toEqual([["JSESSIONID", "new"]]);
});

test.each([
  [reply("<body class='o_dmz'></body>"), "signed the session out"],
  [
    reply("", { status: 403 }),
    "OLAT rejected the session outside the browser: OLAT answered HTTP 403",
  ],
])("verify rejects unusable sessions", async (answer, error) => {
  const failure = verify(STATE, fake(answer));
  await expect(failure).rejects.toThrow(SignInError);
  await expect(verify(STATE, fake(answer))).rejects.toThrow(error);
});

test("verify passes on other failures", async () => {
  const options = { fetch: () => Promise.reject(new TypeError("network down")), minIntervalMs: 0 };
  await expect(verify(STATE, options)).rejects.toThrow(TypeError);
});

test("verify needs cookies", async () => {
  await expect(verify(newSession([]))).rejects.toThrow("OLAT set no cookies; nothing to save");
});
