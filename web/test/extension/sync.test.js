import assert from "node:assert/strict";
import { test } from "node:test";

import { extension, register } from "../../extension/background.js";
import { fakeChrome, settle } from "./fake_chrome.js";

const PAIRING = { instance: "https://i.test", code: "owner" };
const COOKIE = { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" };
/** @type {any} */
const OLAT = { url: "https://lms.uzh.ch/auth/MyCoursesSite/0" };

/** @param {number} status */
function answer(status) {
  /** @type {string[]} */
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return new Response(null, { status });
  };
  return urls;
}

/** @param {ReturnType<typeof fakeChrome>} fake */
const api = (fake) => /** @type {typeof chrome} */ (/** @type {unknown} */ (fake));

test("a session the Worker refused is sent again on the next page", async () => {
  const urls = answer(422);
  const handlers = extension(api(fakeChrome({ pairing: PAIRING, cookies: [COOKIE] })));
  await handlers.pageLoaded(OLAT);
  await handlers.pageLoaded(OLAT);
  assert.equal(urls.length, 2);
});

test("a new session cookie is sent at once; other cookie changes are not", async () => {
  const urls = answer(204);
  const fake = fakeChrome({ pairing: PAIRING, cookies: [COOKIE] });
  register(api(fake));
  fake.cookies.onChanged.fire({ removed: false, cookie: { ...COOKIE, name: "other" } });
  fake.cookies.onChanged.fire({ removed: true, cookie: COOKIE });
  await settle();
  assert.equal(urls.length, 0);
  fake.cookies.onChanged.fire({ removed: false, cookie: { ...COOKIE, domain: ".lms.uzh.ch" } });
  await settle();
  await settle();
  assert.equal(urls.length, 1);
});

test("no session cookie means nothing to send", async () => {
  const urls = answer(204);
  await extension(api(fakeChrome({ pairing: PAIRING }))).pageLoaded(OLAT);
  assert.equal(urls.length, 0);
});
