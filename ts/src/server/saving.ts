/** A session source that skips writes when nothing changed. */
import { type SessionSource, type SessionState, sessionToJson } from "../client/index.ts";

/**
 * ``store`` writing a session back only when OLAT changed it, which keeps store writes
 * (limited on the Workers free plan) to a minimum.
 */
export function savingChanges(store: SessionSource): SessionSource {
  let last: string | null = null;
  return {
    load: async () => {
      const state = await store.load();
      last = state === null ? null : sessionToJson(state);
      return state;
    },
    save: async (state: SessionState) => {
      const json = sessionToJson(state);
      if (json !== last) {
        await store.save(state);
        last = json;
      }
    },
  };
}
