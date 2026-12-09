import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, test } from "vitest";
import { send, toRequest } from "../../../src/hosts/node/adapter.ts";

let server: Server | undefined;
afterEach(() => server?.close());

/** Serve ``handle`` on a free port; returns its URL. */
async function serve(handle: (request: Request) => Promise<Response>): Promise<string> {
  server = createServer(async (req, res) => {
    await send(await handle(await toRequest(req, "https://public.example")), res);
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test("requests keep method, path, headers and body under the public URL", async () => {
  const url = await serve(async (request) =>
    Response.json({
      url: request.url,
      method: request.method,
      body: await request.text(),
      x: request.headers.get("x-a"),
    }),
  );
  const response = await fetch(`${url}/session?a=1`, {
    method: "POST",
    body: "hello",
    headers: { "X-A": "b" },
  });
  expect(await response.json()).toEqual({
    url: "https://public.example/session?a=1",
    method: "POST",
    body: "hello",
    x: "b",
  });
});

test("responses keep status, every Set-Cookie and an empty body", async () => {
  const url = await serve(async (request) => {
    const headers = new Headers({ Location: "/next" });
    headers.append("Set-Cookie", "a=1");
    headers.append("Set-Cookie", "b=2");
    return new Response(request.method === "GET" ? null : "x", { status: 302, headers });
  });
  const response = await fetch(url, { redirect: "manual" });
  expect(response.status).toBe(302);
  expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  expect(await response.text()).toBe("");
});

test("plain responses without cookies", async () => {
  const url = await serve(async () => new Response("ok"));
  const response = await fetch(url, { method: "HEAD" });
  expect(response.status).toBe(200);
  expect(response.headers.getSetCookie()).toEqual([]);
});
