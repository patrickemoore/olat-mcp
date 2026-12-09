import { expect, test } from "vitest";
import { settingsFromEnv } from "../../../src/hosts/node/settings.ts";

const ENV = {
  OLAT_MCP_BASE_URL: "https://olat-mcp-abc.a.run.app/",
  OLAT_MCP_OWNER_CODE: "owner-code-that-is-long-enough",
  OLAT_MCP_SESSION_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
};

test("settings from the environment", () => {
  const settings = settingsFromEnv({ ...ENV, GOOGLE_CLOUD_PROJECT: "my-project", PORT: "9000" });
  expect(settings.baseUrl).toBe("https://olat-mcp-abc.a.run.app");
  expect(settings.googleCloudProject).toBe("my-project");
  expect(settings.keepaliveServiceAccount).toBeUndefined();
  expect(settings.budgetServiceAccount).toBeUndefined();
  expect(settings.firestoreEmulatorHost).toBeUndefined();
  expect(settings.port).toBe(9000);
  expect(settingsFromEnv(ENV).port).toBe(8080);
});

test("the budget's account and a Firestore emulator are read when set", () => {
  const settings = settingsFromEnv({
    ...ENV,
    OLAT_MCP_BUDGET_SERVICE_ACCOUNT: "budget@p.iam.gserviceaccount.com",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8681",
  });
  expect(settings.budgetServiceAccount).toBe("budget@p.iam.gserviceaccount.com");
  expect(settings.firestoreEmulatorHost).toBe("127.0.0.1:8681");
});

test("missing variables are named", () => {
  expect(() =>
    settingsFromEnv({ ...ENV, OLAT_MCP_SESSION_KEY: "", OLAT_MCP_BASE_URL: undefined }),
  ).toThrow("missing environment variables: OLAT_MCP_BASE_URL, OLAT_MCP_SESSION_KEY");
});
