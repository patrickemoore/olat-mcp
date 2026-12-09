/** Wires the setup page's forms and buttons. Nothing leaves the browser except to the Worker. */

import { EXTENSION_LINKS } from "./config.js";
import { send } from "./extension.js";
import { checkCode, connectExtension, ownerCodeFor } from "./flow.js";
import { busy, element, show, showError, value } from "./view.js";
import { BAD_ADDRESS, mcpUrl, pairLink, workerOrigin } from "./worker.js";

// This tab only: a reload after installing the extension keeps the owner code, and closing
// the tab forgets it.
const SAVED = "olat-mcp-worker";

/** @returns {import("./flow.js").Worker | undefined} */
function saved() {
  const text = sessionStorage.getItem(SAVED);
  return text ? JSON.parse(text) : undefined;
}

/** @param {import("./flow.js").Worker} worker */
async function showDone(worker) {
  sessionStorage.setItem(SAVED, JSON.stringify(worker));
  /** @type {HTMLInputElement} */ (element("worker-url")).value = worker.origin;
  element("owner-code").textContent = worker.code;
  element("mcp-url").textContent = mcpUrl(worker.origin);
  show("code-form", false);
  show("claimed", true);
  show("done", true);
  element("claude").onclick = () => openClaude(worker);
  element("extension-status").textContent = "Connecting the extension...";
  element("extension-status").textContent = await connectExtension(worker);
}

/** Open Claude's connector dialog with this browser already known as the owner's. */
async function openClaude(/** @type {import("./flow.js").Worker} */ worker) {
  const tab = window.open("", "_blank"); // opened during the click, so it is not blocked
  try {
    const url = await pairLink(worker.origin, worker.code);
    tab ? tab.location.assign(url) : window.location.assign(url);
  } catch (error) {
    tab?.close();
    showError(error);
  }
}

/** @param {SubmitEvent} event */
async function submitWorker(event) {
  event.preventDefault();
  await busy(/** @type {HTMLFormElement} */ (event.target), async () => {
    const origin = workerOrigin(value("worker-url"));
    if (!origin) {
      throw new Error(BAD_ADDRESS);
    }
    const code = await ownerCodeFor(origin, saved());
    show("code-form", code === undefined);
    if (code !== undefined) {
      await showDone({ origin, code });
    }
  });
}

/** @param {SubmitEvent} event */
async function submitCode(event) {
  event.preventDefault();
  await busy(/** @type {HTMLFormElement} */ (event.target), async () => {
    const origin = workerOrigin(value("worker-url"));
    if (!origin) {
      throw new Error(BAD_ADDRESS);
    }
    await showDone({ origin, code: await checkCode(origin, value("code-input")) });
  });
}

async function copyUrl() {
  await navigator.clipboard.writeText(element("mcp-url").textContent ?? "");
  element("copy").textContent = "Copied";
}

async function load() {
  element("worker-form").onsubmit = submitWorker;
  element("code-form").onsubmit = submitCode;
  element("copy").onclick = copyUrl;
  const store = EXTENSION_LINKS.chrome || EXTENSION_LINKS.edge || EXTENSION_LINKS.github;
  /** @type {HTMLAnchorElement} */ (element("chrome-store")).href = store;
  const hello = await send({ type: "hello" });
  show("extension-installed", Boolean(hello));
  show("extension-install", !hello);
  const worker = saved();
  if (worker) {
    await showDone(worker);
  }
}

void load();
