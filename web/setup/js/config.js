/** Settings shared by the setup page's modules. None of them is a secret. */

export const REPOSITORY = "patrickemoore/olat-mcp";

/**
 * Ids of the extension: the unpacked build (fixed by the manifest's public "key"), then the
 * Chrome Web Store and Edge Add-ons ids once published.
 * @type {readonly string[]}
 */
export const EXTENSION_IDS = ["nghimbcpgnjgfbcdiinegnhogoobhaei"];

export const EXTENSION_LINKS = {
  chrome: "",
  edge: "",
  github: `https://github.com/${REPOSITORY}/tree/main/web/extension`,
};
