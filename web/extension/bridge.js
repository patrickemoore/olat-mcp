/**
 * Content script on the setup page: relays the page's messages to the service worker.
 *
 * Window messages and runtime.sendMessage work in Chrome, Edge, Firefox (desktop and
 * Android) and Orion on iOS, unlike externally_connectable, which Firefox lacks. Only the
 * setup page gets this script, and only messages the page posted to itself are relayed.
 */

const ext = /** @type {typeof chrome} */ (/** @type {any} */ (globalThis).browser ?? chrome);
document.documentElement.dataset.olatMcp = "installed";

window.addEventListener("message", (event) => {
  const data = event.data;
  if (event.source !== window || data?.olatMcp !== "request") {
    return;
  }
  const reply = (/** @type {unknown} */ answer) =>
    window.postMessage({ olatMcp: "reply", id: data.id, answer }, location.origin);
  ext.runtime.sendMessage(data.message).then(reply, () => reply(undefined));
});
