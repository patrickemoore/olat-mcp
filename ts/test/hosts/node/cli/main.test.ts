import { expect, test, vi } from "vitest";
import { explain, run } from "../../../../src/hosts/node/cli/main.ts";
import { VERSION } from "../../../../src/version.ts";
import { fakeDeps } from "./fake-deps.ts";

const served = vi.hoisted(() => [] as string[]);

vi.mock("../../../../src/hosts/node/cli/serve.ts", () => ({
  serveHttp: async () => served.push("http"),
  serveStdio: async () => served.push("stdio"),
}));

test("--version and help go to stdout", async () => {
  const deps = await fakeDeps();
  expect(await run(["--version"], deps)).toBe(0);
  expect(await run([], deps)).toBe(0);
  expect(deps.out[0]).toBe(`olat-mcp ${VERSION}\n`);
  expect(deps.out[1]).toContain("usage: olat-mcp");
});

test("usage errors exit with 2 and show the usage", async () => {
  const deps = await fakeDeps();
  expect(await run(["setup"], deps)).toBe(2);
  expect(deps.err.join("")).toMatch(/^olat-mcp: unknown command: setup\nusage:/);
});

test("serve picks HTTP or stdio", async () => {
  const deps = await fakeDeps();
  expect(await run(["serve", "--http"], deps)).toBe(0);
  expect(await run(["serve"], deps)).toBe(0);
  expect(served).toEqual(["http", "stdio"]);
});

test("login and logout run; failures exit with 1 in one line", async () => {
  const deps = await fakeDeps();
  expect(await run(["login"], deps)).toBe(0);
  expect(await run(["logout"], deps)).toBe(0);
  deps.capture = async () => {
    throw new Error("not signed in after 600 seconds");
  };
  expect(await run(["login"], deps)).toBe(1);
  expect(deps.err.at(-1)).toBe("olat-mcp: not signed in after 600 seconds\n");
});

test("explain", () => {
  expect(explain(new TypeError(""))).toBe("TypeError");
  expect(explain("plain")).toBe("plain");
});
