import { expect, test } from "vitest";
import {
  RemoteSessionStore,
  serviceUrl,
  WrongOwnerCodeError,
} from "../../../../src/hosts/node/cli/remote.ts";

test("serviceUrl normalises instance URLs", () => {
  expect(serviceUrl(" https://olat-mcp-1.a.run.app/mcp/?x=1#code ")).toBe(
    "https://olat-mcp-1.a.run.app",
  );
  expect(serviceUrl("https://host.example/base/")).toBe("https://host.example/base");
  expect(serviceUrl("http://localhost:8080")).toBe("http://localhost:8080");
  for (const bad of ["http://host.example", "not a url", "file:///x"]) {
    expect(() => serviceUrl(bad)).toThrow("--to needs your instance's https:// URL");
  }
});

function store(status: number, body: unknown = null, seen: Request[] = []) {
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Request(input, init));
    return new Response(body === null ? null : JSON.stringify(body), { status });
  };
  return new RemoteSessionStore("https://i.example", "code", fetcher as typeof fetch);
}

test("save, clear and pair send the owner code", async () => {
  const seen: Request[] = [];
  await store(204, null, seen).save('{"cookies":[]}');
  await store(204, null, seen).clear();
  expect(await store(200, { url: "https://i.example/pair/t" }, seen).pair()).toBe(
    "https://i.example/pair/t",
  );
  expect(seen.map((r) => `${r.method} ${r.url}`)).toEqual([
    "POST https://i.example/session",
    "DELETE https://i.example/session",
    "POST https://i.example/pair",
  ]);
  expect(seen[0]?.headers.get("authorization")).toBe("Bearer code");
  expect(seen[0]?.headers.get("content-type")).toBe("application/json");
  expect(await seen[0]?.text()).toBe('{"cookies":[]}');
  expect(seen[1]?.headers.get("content-type")).toBeNull();
});

test("errors say what went wrong", async () => {
  await expect(store(401).clear()).rejects.toThrow(WrongOwnerCodeError);
  await expect(store(429).clear()).rejects.toThrow("the instance is locked");
  await expect(store(500).clear()).rejects.toThrow(
    "the instance answered HTTP 500 to DELETE /session",
  );
  const offline = async () => {
    throw new TypeError("fetch failed");
  };
  const remote = new RemoteSessionStore("https://i.example", "c", offline as typeof fetch);
  await expect(remote.clear()).rejects.toThrow("could not reach https://i.example: TypeError");
});
