import { expect, test } from "vitest";
import { FirestoreStore } from "../../src/storage/firestore.ts";

/** A fake Firestore REST API keeping documents by URL. */
function fakeFirestore(status?: number) {
  const docs = new Map<string, string>();
  const calls: { method: string; url: string; auth: string | null }[] = [];
  const fetcher = async (url: string | URL | Request, init: RequestInit = {}) => {
    const key = String(url);
    const method = init.method ?? "GET";
    calls.push({ method, url: key, auth: new Headers(init.headers).get("Authorization") });
    if (status !== undefined) {
      return new Response("", { status });
    }
    if (method === "PATCH") {
      docs.set(key, String(init.body));
    } else if (method === "DELETE") {
      docs.delete(key);
    }
    const doc = docs.get(key);
    return doc === undefined ? new Response("{}", { status: 404 }) : new Response(doc);
  };
  return { docs, calls, fetcher: fetcher as typeof fetch };
}

test("keeps values in documents named after their keys", async () => {
  const fake = fakeFirestore();
  let now = 1_000_000;
  const opts = { project: "p", token: async () => "tok", fetch: fake.fetcher, now: () => now };
  const store = new FirestoreStore(opts);
  expect(await store.get("client:a/b")).toBeNull();
  await store.put("client:a/b", "v");
  await store.put("used:x", "1", { ttlSeconds: 10 });
  expect(await store.get("client:a/b")).toBe("v");
  expect(await store.get("used:x")).toBe("1");
  now += 10_000;
  expect(await store.get("used:x")).toBeNull();
  await store.delete("client:a/b");
  expect(await store.get("client:a/b")).toBeNull();
});

test("addresses the document by an encoded key, with the token", async () => {
  const fake = fakeFirestore();
  const store = new FirestoreStore({ project: "p", token: async () => "tok", fetch: fake.fetcher });
  await store.get("client:a/b");
  const documents = "https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents";
  expect(fake.calls[0]?.url).toBe(`${documents}/olat-mcp-store/client%253Aa%252Fb`);
  expect(fake.calls[0]?.auth).toBe("Bearer tok");
});

test("a document without a value reads as missing", async () => {
  const fetcher = (async () => new Response("{}")) as unknown as typeof fetch;
  const store = new FirestoreStore({
    project: "p",
    token: async () => "t",
    fetch: fetcher,
    collection: "c",
  });
  expect(await store.get("k")).toBeNull();
});

test("errors from Firestore are raised", async () => {
  const fake = fakeFirestore(403);
  const store = new FirestoreStore({ project: "p", token: async () => "t", fetch: fake.fetcher });
  await expect(store.put("k", "v")).rejects.toThrow("HTTP 403 to PATCH");
});

test("uses the global fetch and clock by default", () => {
  expect(new FirestoreStore({ project: "p", token: async () => "t" })).toBeInstanceOf(
    FirestoreStore,
  );
});

test("talks to another API root, such as an emulator's, when given one", async () => {
  const fake = fakeFirestore();
  const api = "http://127.0.0.1:8681/v1";
  const store = new FirestoreStore({
    project: "p",
    token: async () => "owner",
    api,
    fetch: fake.fetcher,
  });
  await store.get("k");
  expect(fake.calls[0]?.url).toBe(
    `${api}/projects/p/databases/(default)/documents/olat-mcp-store/k`,
  );
});
