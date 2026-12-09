/** The owner-code check, with a delay and a lockout against guessing. */
import type { Store } from "../storage/store.ts";
import type { OwnerCode } from "./owner-code.ts";

export const MAX_FAILURES = 10;
/** Seconds: failures are counted over this span, and it is the lockout length. */
export const WINDOW = 15 * 60;
export const FAILURES_KEY = "auth:failures";

export type Verdict = "ok" | "wrong" | "locked";

interface Failures {
  times: number[];
  lockedUntil: number;
}

/**
 * Compares owner codes and counts failures, shared by every route that asks for one.
 *
 * The delay slows a single guesser; the lockout caps parallel ones at ``MAX_FAILURES`` per
 * ``WINDOW``. The count lives in the store so that every instance sees it; within one
 * instance, checks run one at a time so a burst can't all be compared before it is counted.
 */
export class OwnerCheck {
  private queue: Promise<unknown> = Promise.resolve();

  private readonly owner: OwnerCode;
  private readonly store: Store;
  private readonly delayMs: number;
  private readonly clock: () => number;

  constructor(owner: OwnerCode, store: Store, delayMs = 1000, clock: () => number = Date.now) {
    this.owner = owner;
    this.store = store;
    this.delayMs = delayMs;
    this.clock = clock;
  }

  /** Judge one attempt; while locked out, every attempt is refused unchecked. */
  async check(given: string): Promise<Verdict> {
    const verdict = this.queue.then(() => this.judge(given));
    this.queue = verdict.catch(() => undefined);
    const result = await verdict;
    if (result === "wrong") {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    return result;
  }

  private async judge(given: string): Promise<Verdict> {
    const now = this.clock() / 1000;
    const state = await this.load();
    if (now < state.lockedUntil) {
      return "locked";
    }
    if (await this.owner.matches(given)) {
      return "ok";
    }
    const times = [...state.times.filter((t) => now - t < WINDOW), now];
    const locked = times.length >= MAX_FAILURES;
    const next = locked ? { times: [], lockedUntil: now + WINDOW } : { times, lockedUntil: 0 };
    await this.store.put(FAILURES_KEY, JSON.stringify(next), { ttlSeconds: WINDOW });
    return "wrong";
  }

  private async load(): Promise<Failures> {
    const text = await this.store.get(FAILURES_KEY);
    return text === null ? { times: [], lockedUntil: 0 } : (JSON.parse(text) as Failures);
  }
}
