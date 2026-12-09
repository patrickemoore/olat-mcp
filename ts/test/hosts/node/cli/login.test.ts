import { expect, test } from "vitest";
import { sessionToJson } from "../../../../src/client/session-json.ts";
import { localStores } from "../../../../src/hosts/node/cli/local.ts";
import { login, logout } from "../../../../src/hosts/node/cli/login.ts";
import { fakeDeps, SIGNED_IN } from "./fake-deps.ts";

const TO = "https://olat-mcp-1.a.run.app#owner";

/** A fetch that answers each call with the next status, and records the calls. */
function instance(statuses: number[], calls: string[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push(
      `${request.method} ${new URL(request.url).pathname} ${request.headers.get("authorization")}`,
    );
    const status = statuses.shift() ?? 204;
    const body = status === 200 ? JSON.stringify({ url: "https://claude.example/pair" }) : null;
    return new Response(body, { status });
  };
}

test("login saves the verified session on this computer; logout deletes it", async () => {
  const verified = { ...SIGNED_IN, signedInAt: "2026-12-09T10:00:00+00:00" };
  const deps = await fakeDeps({ verify: async () => verified });
  expect(await login(undefined, 600, deps)).toBe(0);
  const { session, folder } = await localStores(deps);
  expect(await session.load()).toEqual(JSON.parse(sessionToJson(verified)));
  expect(deps.err.at(-1)).toBe(`Signed in. OLAT session saved to ${folder}.\n`);
  expect(await logout(undefined, deps)).toBe(0);
  expect(await session.load()).toBeNull();
  expect(deps.opened).toEqual([]);
});

test("login --to pushes the session, then opens Claude's pairing link", async () => {
  const calls: string[] = [];
  const deps = await fakeDeps({ fetch: instance([204, 200], calls) as typeof fetch });
  expect(await login(TO, 600, deps)).toBe(0);
  expect(calls).toEqual(["POST /session Bearer owner", "POST /pair Bearer owner"]);
  expect(deps.opened).toEqual(["https://claude.example/pair"]);
  expect(deps.err.join("")).toContain("your instance at https://olat-mcp-1.a.run.app");
});

test("a wrong owner code is asked for again, up to three tries", async () => {
  const calls: string[] = [];
  const deps = await fakeDeps({ fetch: instance([401, 401, 204], calls) as typeof fetch });
  expect(await logout(TO, deps)).toBe(0);
  expect(calls.map((c) => c.split(" ").at(-1))).toEqual(["owner", "asked-code", "asked-code"]);
  expect(deps.asked).toHaveLength(2);
  const failing = await fakeDeps({ fetch: instance([401, 401, 401], []) as typeof fetch });
  await expect(logout(TO, failing)).rejects.toThrow("the instance rejected the owner code.");
});

test("other errors are not retried", async () => {
  const calls: string[] = [];
  const deps = await fakeDeps({ fetch: instance([500], calls) as typeof fetch });
  await expect(logout(TO, deps)).rejects.toThrow("HTTP 500");
  expect(calls).toHaveLength(1);
});

test("the pairing link is printed when no browser opens, skipped on older instances", async () => {
  const deps = await fakeDeps({
    fetch: instance([204, 200], []) as typeof fetch,
    openUrl: async () => false,
  });
  await login(TO, 600, deps);
  expect(deps.err.at(-1)).toBe(
    "To connect Claude, open this link within 2 minutes:\n  https://claude.example/pair\n",
  );
  const old = await fakeDeps({ fetch: instance([204, 404], []) as typeof fetch });
  expect(await login(TO, 600, old)).toBe(0);
  expect(old.opened).toEqual([]);
});
