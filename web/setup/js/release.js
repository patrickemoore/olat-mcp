/** The newest published release: the page always deploys a released image and config. */

import { REPOSITORY } from "./config.js";

/**
 * The newest release's version, such as ``0.2.0``.
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string>}
 */
export async function latestVersion(fetcher = globalThis.fetch.bind(globalThis)) {
  const response = await fetcher(`https://api.github.com/repos/${REPOSITORY}/releases/latest`);
  if (!response.ok) {
    throw new Error(`GitHub answered HTTP ${response.status}; try again in a few minutes.`);
  }
  const tag = String((await response.json()).tag_name);
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
    throw new Error(`Unexpected release tag ${tag}`);
  }
  return tag.slice(1);
}
