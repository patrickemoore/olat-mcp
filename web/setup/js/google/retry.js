/** Retry calls that fail while Google is still switching a new project on. */

import { ApiError, wait } from "./api.js";

/** Statuses a fresh project answers with for a minute or two after creation. */
const PASSING = new Set([400, 403, 404, 409, 429, 500, 503]);

/**
 * Run ``action``; on a passing error, wait and try again, up to ``tries`` times.
 * @template T
 * @param {() => Promise<T>} action
 * @param {{ tries?: number, delay?: number, sleep?: (ms: number) => Promise<void> }} [options]
 * @returns {Promise<T>}
 */
export async function retry(action, { tries = 6, delay = 10_000, sleep = wait } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const passing = error instanceof ApiError && PASSING.has(error.status);
      if (!passing || attempt >= tries) {
        throw error;
      }
      await sleep(delay);
    }
  }
}
