import assert from "node:assert/strict";
import { test } from "node:test";

import { extension, register, SETUP_PAGE } from "../../extension/background.js";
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

test("clicking connects and shows it on the button", async () => {
  answer(204);
  const fake = fakeChrome({ pairing: PAIRING, cookies: [COOKIE] });
  await extension(api(fake)).clicked();
  assert.equal(fake.shown.badge, "");
  assert.match(fake.shown.title, /Connected/);
  assert.deepEqual(fake.opened, []);
});

test("clicking opens OLAT when signed out, and the setup page when unpaired", async () => {
  answer(422);
  const signedOut = fakeChrome({ pairing: PAIRING, cookies: [COOKIE] });
  await extension(api(signedOut)).clicked();
  assert.deepEqual(signedOut.opened, ["https://lms.uzh.ch/"]);
  assert.equal(signedOut.shown.badge, "!");
  const unpaired = fakeChrome();
  await extension(api(unpaired)).clicked();
  assert.deepEqual(unpaired.opened, [SETUP_PAGE]);
});

test("OLAT pages send each new session once", async () => {
  const urls = answer(204);
  const cookies = [COOKIE];
  const handlers = extension(api(fakeChrome({ pairing: PAIRING, cookies })));
  await handlers.pageLoaded(/** @type {any} */ ({ url: "https://example.test/" }));
  assert.equal(urls.length, 0);
  await handlers.pageLoaded(OLAT);
  await handlers.pageLoaded(OLAT);
  assert.equal(urls.length, 1);
  cookies[0] = { ...COOKIE, value: "signed in again" };
  await handlers.pageLoaded(OLAT);
  assert.equal(urls.length, 2);
});

test("registered listeners react to clicks, page loads and the setup page", async () => {
  const urls = answer(204);
  const fake = fakeChrome({ cookies: [COOKIE] });
  register(api(fake));
  /** @type {any[]} */
  const replies = [];
  const push = (/** @type {any} */ r) => replies.push(r);
  const page = { url: `${SETUP_PAGE}#done` };
  const [other] = fake.runtime.onMessage.fire({ type: "hello" }, { url: "https://evil/" }, push);
  assert.equal(other, false);
  fake.runtime.onMessage.fire({ type: "hello" }, page, push);
  fake.runtime.onMessage.fire({ type: "pair", ...PAIRING }, page, push);
  await settle();
  await settle();
  assert.deepEqual(replies[0], { installed: true });
  assert.equal(replies[1].connected, true);
  assert.deepEqual(fake.stored.pairing, PAIRING);
  fake.action.onClicked.fire();
  await settle();
  assert.equal(urls.length, 2);
});

test("finished OLAT page loads reconnect, others are ignored", async () => {
  const urls = answer(204);
  const fake = fakeChrome({ pairing: PAIRING, cookies: [COOKIE] });
  register(api(fake));
  fake.tabs.onUpdated.fire(1, { status: "loading" }, OLAT);
  await settle();
  assert.equal(urls.length, 0);
  fake.tabs.onUpdated.fire(1, { status: "complete" }, OLAT);
  await settle();
  assert.equal(urls.length, 1);
});
