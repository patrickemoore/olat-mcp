/** Settings shared by the setup page's modules. None of them is a secret. */

export const REPOSITORY = "patrickemoore/olat-mcp";

/** Chrome Web Store and Edge Add-ons ids of the extension, and the unpacked dev build's id. */
/** @type {readonly string[]} */
export const EXTENSION_IDS = [];

export const EXTENSION_LINKS = {
  chrome: "",
  edge: "",
  github: `https://github.com/${REPOSITORY}/tree/main/web/extension`,
};
