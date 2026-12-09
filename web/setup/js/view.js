/** Small helpers for the page's elements. */

/** @param {string} id */
export function element(id) {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`#${id} is missing from the page`);
  }
  return found;
}

/**
 * The trimmed value of the input ``id``.
 * @param {string} id
 */
export function value(id) {
  return /** @type {HTMLInputElement} */ (element(id)).value.trim();
}

/**
 * Show or hide the element ``id``.
 * @param {string} id
 * @param {boolean} visible
 */
export function show(id, visible) {
  element(id).hidden = !visible;
}

/**
 * Show ``error``'s message in the page's alert, or clear it.
 * @param {unknown} [error]
 */
export function showError(error) {
  const alert = element("error");
  alert.textContent = error instanceof Error ? error.message : String(error ?? "");
  alert.hidden = error === undefined;
}

/**
 * Run ``action`` while the form's submit button is disabled; show what it throws.
 * @param {HTMLFormElement} form
 * @param {() => Promise<void>} action
 */
export async function busy(form, action) {
  const button = form.querySelector("button");
  button?.setAttribute("disabled", "");
  showError();
  try {
    await action();
  } catch (error) {
    showError(error);
  } finally {
    button?.removeAttribute("disabled");
  }
}
