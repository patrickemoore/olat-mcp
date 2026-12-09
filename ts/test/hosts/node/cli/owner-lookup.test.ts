import { expect, test } from "vitest";
import {
  fromGcloud,
  gcloudCommand,
  ownerCode,
  PROMPT,
} from "../../../../src/hosts/node/cli/owner-lookup.ts";
import { fakeDeps } from "./fake-deps.ts";

const URL = "https://olat-mcp-123456.europe-west6.run.app";

test("the gcloud command names the instance's project", () => {
  expect(gcloudCommand(URL).join(" ")).toBe(
    "gcloud secrets versions access latest --secret=olat-mcp-owner-code --project=123456",
  );
  expect(gcloudCommand("https://other.example").at(-1)).toBe("--project=YOUR_PROJECT_ID");
});

test("fromGcloud runs gcloud only when the project is known", async () => {
  const calls: string[] = [];
  const deps = await fakeDeps({
    platform: "win32",
    run: async (command, args) => {
      calls.push([command, ...args].join(" "));
      return "from-gcloud";
    },
  });
  expect(await fromGcloud("https://other.example", deps)).toBeNull();
  expect(await fromGcloud(URL, deps)).toBe("from-gcloud");
  expect(calls).toEqual([
    gcloudCommand(URL)
      .join(" ")
      .replace(/^gcloud/, "gcloud.cmd"),
  ]);
});

test("ownerCode looks in the URL, the environment, gcloud, then asks", async () => {
  const deps = await fakeDeps();
  expect(await ownerCode(`${URL}#from%20url`, deps)).toBe("from url");
  deps.env.OLAT_MCP_OWNER_CODE = "from-env";
  expect(await ownerCode(URL, deps)).toBe("from-env");
  deps.env = {};
  deps.run = async () => "from-gcloud";
  expect(await ownerCode(URL, deps)).toBe("from-gcloud");
  deps.run = async () => null;
  expect(await ownerCode(URL, deps)).toBe("asked-code");
  expect(deps.asked).toEqual([PROMPT]);
  expect(deps.err.join("")).toContain("--project=123456");
});
