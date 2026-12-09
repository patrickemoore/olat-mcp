import { expect, test, vi } from "vitest";
import { nodeDeps } from "../../../../src/hosts/node/cli/deps.ts";
import { SIGNED_IN } from "./fake-deps.ts";

vi.mock("../../../../src/hosts/node/cli/browser.ts", () => ({
  captureSession: async (seconds: number) => ({ ...SIGNED_IN, windowId: String(seconds) }),
}));
vi.mock("../../../../src/client/auth/verify.ts", () => ({
  verify: async (state: unknown) => ({ verified: state }),
}));
vi.mock("../../../../src/hosts/node/cli/system.ts", () => ({
  openUrl: async (url: string, platform: string) => `${platform} ${url}` !== "",
  runCommand: async () => "ran",
}));
vi.mock("../../../../src/hosts/node/cli/prompt.ts", () => ({
  askHidden: async (prompt: string) => `answer to ${prompt}`,
}));

test("nodeDeps wires this process and the real commands", async () => {
  const deps = nodeDeps();
  expect(deps.env).toBe(process.env);
  expect(deps.platform).toBe(process.platform);
  const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const err = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  deps.stdout("o");
  deps.stderr("e");
  expect(out).toHaveBeenCalledWith("o");
  expect(err).toHaveBeenCalledWith("e");
  vi.restoreAllMocks();
  expect(await deps.ask("Code: ")).toBe("answer to Code: ");
  expect(await deps.openUrl("https://x")).toBe(true);
  expect(await deps.run("gcloud", [])).toBe("ran");
  expect((await deps.capture(7)).windowId).toBe("7");
  expect(await deps.verify(SIGNED_IN)).toEqual({ verified: SIGNED_IN });
  const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
  expect(await (await deps.fetch("https://x")).text()).toBe("ok");
  fetched.mockRestore();
});
