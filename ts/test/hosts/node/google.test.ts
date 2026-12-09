import { afterEach, expect, test, vi } from "vitest";
import { budgetFor, storeFor } from "../../../src/hosts/node/google.ts";
import type { NodeSettings } from "../../../src/hosts/node/settings.ts";
import type { App } from "../../../src/hosts/routes.ts";
import { FirestoreStore } from "../../../src/storage/firestore.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { oidc, testKeys } from "../../support/google.ts";

const SETTINGS: NodeSettings = {
  baseUrl: "https://olat-mcp-abc.a.run.app",
  ownerCode: "owner-code-that-is-long-enough",
  sessionKey: "a-session-key-that-is-long-enough-0123456789",
  keepaliveServiceAccount: undefined,
  budgetServiceAccount: undefined,
  googleCloudProject: undefined,
  firestoreEmulatorHost: undefined,
  port: 0,
};

afterEach(() => vi.unstubAllGlobals());

test("Firestore on Cloud Run, memory elsewhere", () => {
  expect(storeFor(SETTINGS)).toBeInstanceOf(MemoryStore);
  expect(storeFor({ ...SETTINGS, googleCloudProject: "p" })).toBeInstanceOf(FirestoreStore);
});

test("FIRESTORE_EMULATOR_HOST points the store at an emulator, as Google's clients do", async () => {
  const calls: [string, string | null][] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push([url, new Headers(init.headers).get("Authorization")]);
    return new Response("{}", { status: 404 });
  });
  const store = storeFor({
    ...SETTINGS,
    googleCloudProject: "p",
    firestoreEmulatorHost: "127.0.0.1:8681",
  });
  expect(await store.get("k")).toBeNull();
  expect(calls).toEqual([
    [
      "http://127.0.0.1:8681/v1/projects/p/databases/(default)/documents/olat-mcp-store/k",
      "Bearer owner",
    ],
  ]);
});

test("/budget needs both the budget's account and the project", () => {
  const log = () => undefined;
  const budget = "budget@project.iam.gserviceaccount.com";
  expect(budgetFor({ ...SETTINGS, budgetServiceAccount: budget }, testKeys, log)).toBeNull();
  expect(budgetFor({ ...SETTINGS, googleCloudProject: "p" }, testKeys, log)).toBeNull();
  const both = { ...SETTINGS, budgetServiceAccount: budget, googleCloudProject: "p" };
  expect(budgetFor(both, testKeys, log)).toBeTypeOf("function");
});

test("/budget unlinks billing with the metadata server's token", async () => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(url);
    return Response.json({ access_token: "ya29.token", expires_in: 3599 });
  });
  const budget = "budget@project.iam.gserviceaccount.com";
  const settings = { ...SETTINGS, budgetServiceAccount: budget, googleCloudProject: "p" };
  const route = budgetFor(settings, testKeys, () => undefined);
  const notice = btoa(JSON.stringify({ costAmount: 6, budgetAmount: 5, currencyCode: "USD" }));
  const request = new Request(`${SETTINGS.baseUrl}/budget`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await oidc({ email: budget })}` },
    body: JSON.stringify({ message: { data: notice } }),
  });
  expect((await route?.(request, {} as App))?.status).toBe(204);
  expect(urls[1]).toBe("https://cloudbilling.googleapis.com/v1/projects/p/billingInfo");
});
