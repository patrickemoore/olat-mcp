import { afterEach, expect, test, vi } from "vitest";
import { cookie, newSession } from "../../src/client/session.ts";
import { Transport, USER_AGENT } from "../../src/client/transport.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("uses the global fetch and sends the session's headers", async () => {
  const fetch = vi.fn(async () => new Response("ok", { headers: { "set-cookie": "b=2; Path=/" } }));
  vi.stubGlobal("fetch", fetch);
  const transport = new Transport(newSession([cookie("a", "1")]));
  const response = await transport.send({ method: "GET", path: "/auth/x?y=1" });
  expect(await response.text()).toBe("ok");
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://lms.uzh.ch/auth/x?y=1");
  const headers = new Headers(init.headers);
  expect([
    headers.get("cookie"),
    headers.get("user-agent"),
    headers.get("accept-language"),
  ]).toEqual(["a=1", USER_AGENT, "en"]);
  expect([init.redirect, init.body]).toEqual(["manual", undefined]);
  expect(transport.state.cookies.map((c) => c.name)).toEqual(["a", "b"]);
});

test("sends no cookie header without cookies", async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null));
  const transport = new Transport(newSession([]), { fetch });
  await transport.send({ method: "POST", path: "/auth/x/", form: { a: "1 2" } });
  const init = fetch.mock.calls[0]?.[1];
  expect(new Headers(init?.headers).has("cookie")).toBe(false);
  expect(String(init?.body)).toBe("a=1+2");
});
