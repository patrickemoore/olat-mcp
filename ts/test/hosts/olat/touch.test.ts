import { expect, test } from "vitest";
import { isSignedOut, safeUrl, touchOlat } from "../../../src/hosts/olat/touch.ts";
import type { SessionState } from "../../../src/storage/session-state.ts";

const STATE: SessionState = {
  cookies: [{ name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" }],
  window_id: "123",
  signed_in_at: null,
};
const SIGNED_IN = '<html><body class="o_body">Courses</body></html>';
const SIGNED_OUT = '<html><body id="b" class="o_body o_dmz">Login</body></html>';
const RELOAD =
  '<script>window.location.replace("/auth/MyCoursesSite/0?oow=" + window.name)</script>';

/** A fake OLAT answering with ``responses`` in turn, recording what it was asked. */
function olat(...responses: Response[]) {
  const asked: { url: string; cookie: string | null; redirect?: RequestRedirect }[] = [];
  const fetcher = async (url: string | URL | Request, init: RequestInit = {}) => {
    asked.push({
      url: String(url),
      cookie: new Headers(init.headers).get("Cookie"),
      ...(init.redirect ? { redirect: init.redirect } : {}),
    });
    return responses.shift() ?? new Response(SIGNED_IN);
  };
  return { asked, fetcher: fetcher as typeof fetch };
}

test("only safe OLAT paths are fetched, with the window id", () => {
  expect(safeUrl("/auth/MyCoursesSite/0", "9")).toBe(
    "https://lms.uzh.ch/auth/MyCoursesSite/0?oow=9",
  );
  expect(safeUrl("/auth/X?oow=1", "9")).toBe("https://lms.uzh.ch/auth/X?oow=1");
  expect(() => safeUrl("https://evil.example/auth/X", "9")).toThrow("refusing");
  expect(() => safeUrl("/auth/1%3A2%3A3", "9")).toThrow("refusing");
});

test("signed-out pages are recognised by the body class", () => {
  expect(isSignedOut(SIGNED_OUT)).toBe(true);
  expect(isSignedOut(SIGNED_IN)).toBe(false);
  expect(isSignedOut("no body")).toBe(false);
});

test("follows redirects and the reload page, keeping refreshed cookies", async () => {
  const redirect = new Response(null, {
    status: 302,
    headers: { Location: "/auth/MyCoursesSite/0?x=1" },
  });
  redirect.headers.append("Set-Cookie", "JSESSIONID=fresh; Path=/");
  const fake = olat(redirect, new Response(RELOAD), new Response(SIGNED_IN));
  const fresh = await touchOlat(STATE, fake.fetcher);
  expect(fresh?.cookies[0]?.value).toBe("fresh");
  expect(fake.asked.map((a) => a.url)).toEqual([
    "https://lms.uzh.ch/auth/MyCoursesSite/0?oow=123",
    "https://lms.uzh.ch/auth/MyCoursesSite/0?x=1&oow=123",
    "https://lms.uzh.ch/auth/MyCoursesSite/0?oow=123",
  ]);
  expect(fake.asked[0]?.cookie).toBe("JSESSIONID=s");
  expect(fake.asked[1]?.cookie).toBe("JSESSIONID=fresh");
  expect(fake.asked[0]?.redirect).toBe("manual");
});

test("a signed-out session is null; errors and loops are raised", async () => {
  expect(await touchOlat(STATE, olat(new Response(SIGNED_OUT)).fetcher)).toBeNull();
  await expect(touchOlat(STATE, olat(new Response("", { status: 500 })).fetcher)).rejects.toThrow(
    "HTTP 500",
  );
  const loop = Array.from({ length: 8 }, () => new Response(RELOAD));
  await expect(touchOlat(STATE, olat(...loop).fetcher)).rejects.toThrow("too many redirects");
  const away = new Response(null, { status: 302, headers: { Location: "https://evil.example/" } });
  await expect(touchOlat(STATE, olat(away).fetcher)).rejects.toThrow("refusing");
});
