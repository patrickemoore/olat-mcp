import { expect, test } from "vitest";
import { billingUrl } from "../../../src/hosts/google/budget.ts";
import { APP, auth, BILLING, post, push, setup } from "../../support/budget.ts";

test("other paths and methods fall through", async () => {
  const { route } = setup();
  expect(await route(post(push(9), await auth(), "POST", "/other"), APP)).toBeNull();
  expect(await route(post("", await auth(), "GET"), APP)).toBeNull();
});

test("below the budget, billing is left alone", async () => {
  const { google, route } = setup();
  expect((await route(post(push(4.99), await auth()), APP))?.status).toBe(204);
  expect(google.requests).toEqual([]);
});

test.each([5.0, 7.5])("reaching the budget unlinks billing (%s)", async (cost) => {
  const { google, lines, route } = setup();
  expect((await route(post(push(cost), await auth()), APP))?.status).toBe(204);
  const [token, unlink] = google.requests;
  expect(token?.headers.get("Metadata-Flavor")).toBe("Google");
  expect([unlink?.method, unlink?.url]).toEqual(["PUT", BILLING]);
  expect(await unlink?.json()).toEqual({ billingAccountName: "" });
  expect(unlink?.headers.get("Authorization")).toBe("Bearer ya29.token");
  expect(lines).toEqual([`cost ${cost.toFixed(1)} USD reached budget 5.0: unlinking billing`]);
});

test("a failed unlink asks Pub/Sub to retry", async () => {
  const { lines, route } = setup(403);
  expect((await route(post(push(6), await auth()), APP))?.status).toBe(500);
  expect(lines[1]).toBe(
    "unlinking billing failed; Pub/Sub will retry: Cloud Billing answered HTTP 403",
  );
});

test.each([
  "not json",
  "[]",
  '{"message": {}}',
  '{"message": {"data": "%%%"}}',
  JSON.stringify({ message: { data: btoa('{"costAmount": 1}') } }),
  JSON.stringify({ message: { data: btoa("nope") } }),
])("a malformed push is refused (%s)", async (body) => {
  const { google, route } = setup();
  expect((await route(post(body, await auth()), APP))?.status).toBe(400);
  expect(google.requests).toEqual([]);
});

test("whole amounts are logged as Python printed them, large ones as they are", async () => {
  const { lines, route } = setup();
  await route(post(push(1e16, 12), await auth()), APP);
  expect(lines[0]).toBe("cost 10000000000000000 USD reached budget 12.0: unlinking billing");
  expect(billingUrl("p")).toBe("https://cloudbilling.googleapis.com/v1/projects/p/billingInfo");
});
