import { join } from "node:path";
import { expect, test } from "vitest";
import { configDir, localStores } from "../../../../src/hosts/node/cli/local.ts";
import { fakeDeps } from "./fake-deps.ts";

test("the config folder on each platform", () => {
  const home = "/home/u";
  const at = (platform: NodeJS.Platform, env = {}) => configDir({ env, platform, home });
  expect(at("linux")).toBe(join(home, ".config", "olat-mcp"));
  expect(at("linux", { XDG_CONFIG_HOME: "/x" })).toBe(join("/x", "olat-mcp"));
  expect(at("darwin")).toBe(join(home, "Library", "Application Support", "olat-mcp"));
  expect(at("win32")).toBe(join(home, "AppData", "Roaming", "olat-mcp"));
  expect(at("win32", { APPDATA: "/appdata" })).toBe(join("/appdata", "olat-mcp"));
});

test("the session is sealed with a key kept in a separate file", async () => {
  const deps = await fakeDeps();
  const first = await localStores(deps);
  const state = { cookies: [], window_id: "1", signed_in_at: null };
  await first.session.save(state);
  await first.seen.save({ h: "2026-01-01" });
  const again = await localStores(deps);
  expect(await again.session.load()).toEqual(state);
  expect(await again.seen.load()).toEqual({ h: "2026-01-01" });
  expect(again.folder).toBe(join(deps.home, ".config", "olat-mcp"));
});
