/** Keeping the stored OLAT session alive, and checking a pushed one before it is saved. */
import type { Verifier } from "../../auth/context.ts";
import type { SessionStore } from "../../storage/session.ts";
import type { SessionState } from "../../storage/session-state.ts";
import { touchOlat } from "./touch.ts";

/** Touches OLAT with a session: refreshed state, or null once OLAT has signed it out. */
export type Touch = (state: SessionState) => Promise<SessionState | null>;

/** A :type:`Touch` that talks to lms.uzh.ch with ``fetcher``. */
export function olatTouch(fetcher?: typeof fetch): Touch {
  return (state) => touchOlat(state, fetcher);
}

/** Checks that a session captured in the browser also works from plain HTTP. */
export function olatVerifier(touch: Touch): Verifier {
  return async (state) => {
    if (state.cookies.length === 0) {
      throw new Error("OLAT set no cookies; nothing to save");
    }
    let fresh: SessionState | null;
    try {
      fresh = await touch(state);
    } catch (error) {
      throw new Error(`OLAT rejected the session outside the browser: ${String(error)}`);
    }
    if (fresh === null) {
      throw new Error("OLAT signed the session out as soon as it left the browser");
    }
    return fresh;
  };
}

/**
 * Touch the stored session so it does not idle out; false if there is none any more.
 *
 * The session is saved again only when OLAT changed its cookies, which keeps store writes
 * (limited on the Workers free plan) to a minimum.
 */
export async function keepAlive(session: SessionStore, touch: Touch): Promise<boolean> {
  const state = await session.load();
  const fresh = state === null ? null : await touch(state);
  if (state === null || fresh === null) {
    return false;
  }
  if (JSON.stringify(fresh.cookies) !== JSON.stringify(state.cookies)) {
    await session.save(fresh);
  }
  return true;
}
