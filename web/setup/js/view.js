/** The page's progress list and prompts: the ``Ui`` that ``setUp`` reports to. */

/** @param {string} id */
export function element(id) {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`#${id} is missing from the page`);
  }
  return found;
}

/**
 * Show ``node`` and resolve when ``button`` is clicked, then hide ``node`` again.
 * @param {HTMLElement} node
 * @param {HTMLElement} button
 * @returns {Promise<void>}
 */
function until(node, button) {
  node.hidden = false;
  return new Promise((resolve) => {
    button.addEventListener(
      "click",
      () => {
        node.hidden = true;
        resolve();
      },
      { once: true },
    );
  });
}

/** @type {import("./flow.js").Ui} */
export const view = {
  step(step, state, detail = "") {
    const item = document.querySelector(`[data-step="${step}"]`);
    item?.setAttribute("data-state", state);
    const note = item?.querySelector(".detail");
    if (note) {
      note.textContent = detail;
    }
  },
  async chooseAccount(accounts) {
    const select = /** @type {HTMLSelectElement} */ (element("billing-select"));
    select.replaceChildren(...accounts.map((a) => new Option(a.displayName, a.name)));
    await until(element("billing-choose"), element("billing-continue"));
    return select.value;
  },
  needBillingAccount() {
    return until(element("billing-create"), element("billing-retry"));
  },
  buildLogs(url) {
    const logs = /** @type {HTMLAnchorElement} */ (element("build-logs"));
    logs.href = url;
    logs.hidden = !url;
  },
};
