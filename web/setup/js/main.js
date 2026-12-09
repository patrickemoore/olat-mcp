/** Wires the setup page's buttons to the setup flow. */

import { pairExtension, send } from "./extension.js";
import { setUp } from "./flow.js";
import { Google } from "./google/api.js";
import { signIn } from "./google/auth.js";
import { pairLink } from "./steps/finish.js";
import { element, view } from "./view.js";

const SAVED = "olat-mcp-instance"; // this tab only, so a reload after installing keeps it

/** @param {unknown} error */
function fail(error) {
  element("error").textContent = error instanceof Error ? error.message : String(error);
  element("error").hidden = false;
  element("start").removeAttribute("disabled");
}

/** @param {import("./flow.js").Instance} instance */
async function connectExtension(instance) {
  const answer = await pairExtension(instance.instance, instance.code);
  const status = element("extension-status");
  if (!answer.installed) {
    status.textContent = "Not installed yet. Add it above, reload this page, and it connects.";
  } else {
    status.textContent = answer.message ?? "Connected to your instance.";
  }
}

/** @param {import("./flow.js").Instance} instance */
function showDone(instance) {
  sessionStorage.setItem(SAVED, JSON.stringify(instance));
  element("mcp-url").textContent = `${instance.instance}/mcp`;
  element("owner-code").textContent = instance.code;
  element("done").hidden = false;
  element("claude").onclick = () => openClaude(instance);
  void connectExtension(instance);
}

/** Open Claude's connector dialog with this browser already known as the owner's. */
async function openClaude(/** @type {import("./flow.js").Instance} */ instance) {
  const tab = window.open("", "_blank"); // opened during the click, so it is not blocked
  try {
    const url = await pairLink(instance.instance, instance.code);
    tab ? tab.location.assign(url) : window.location.assign(url);
  } catch (error) {
    tab?.close();
    fail(error);
  }
}

async function start() {
  element("start").setAttribute("disabled", "");
  element("error").hidden = true;
  try {
    const google = new Google(await signIn());
    element("progress").hidden = false;
    showDone(await setUp(google, view));
  } catch (error) {
    fail(error);
  }
}

async function load() {
  element("start").onclick = start;
  const hello = await send({ type: "hello" });
  element("extension-installed").hidden = !hello;
  element("extension-install").hidden = Boolean(hello);
  const saved = sessionStorage.getItem(SAVED);
  if (saved) {
    showDone(JSON.parse(saved));
  }
}

void load();
