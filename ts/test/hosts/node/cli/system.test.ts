import { EventEmitter } from "node:events";
import { beforeEach, expect, test, vi } from "vitest";
import { openerFor, openUrl, runCommand } from "../../../../src/hosts/node/cli/system.ts";

const spawned = vi.hoisted(() => ({ calls: [] as unknown[][], event: "spawn" }));

vi.mock("node:child_process", async (original) => ({
  ...(await original<typeof import("node:child_process")>()),
  spawn: (...args: unknown[]) => {
    spawned.calls.push(args);
    const child = Object.assign(new EventEmitter(), { unref: () => undefined });
    setTimeout(() => child.emit(spawned.event, new Error("ENOENT")), 0);
    return child;
  },
}));

beforeEach(() => {
  spawned.calls = [];
});

test("the browser opener on each platform", () => {
  const url = "https://claude.ai/x?a=1&b=2";
  expect(openerFor(url, "darwin")).toEqual(["open", [url]]);
  expect(openerFor(url, "win32")).toEqual(["rundll32", ["url.dll,FileProtocolHandler", url]]);
  expect(openerFor(url, "linux")).toEqual(["xdg-open", [url]]);
});

test("openUrl starts the opener detached and reports whether it started", async () => {
  spawned.event = "spawn";
  expect(await openUrl("https://claude.ai", "linux")).toBe(true);
  expect(spawned.calls[0]?.slice(0, 2)).toEqual(["xdg-open", ["https://claude.ai"]]);
  spawned.event = "error";
  expect(await openUrl("https://claude.ai", "linux")).toBe(false);
});

test("runCommand returns trimmed output, or null on failure or silence", async () => {
  const node = process.execPath;
  expect(await runCommand(node, ["-e", "process.stdout.write(' code \\n')"])).toBe("code");
  expect(await runCommand(node, ["-e", ""])).toBeNull();
  expect(await runCommand(node, ["-e", "process.exit(3)"])).toBeNull();
  expect(await runCommand("olat-mcp-no-such-program", [])).toBeNull();
});
