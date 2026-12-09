/** Politeness towards lms.uzh.ch: one request at a time, a minimum gap between requests. */

/** Time as the pacer sees it; tests pass a fake one. */
export interface Clock {
  /** Milliseconds on a clock that never goes back. */
  now(): number;
  /** Resolve after ``ms`` milliseconds. */
  sleep(ms: number): Promise<void>;
}

export const systemClock: Clock = {
  now: () => performance.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** Serialises work and spaces out requests by at least ``minIntervalMs``. */
export class Pacer {
  readonly #clock: Clock;
  readonly #minIntervalMs: number;
  #tail: Promise<unknown> = Promise.resolve();
  #last = Number.NEGATIVE_INFINITY;

  constructor(clock: Clock, minIntervalMs: number) {
    this.#clock = clock;
    this.#minIntervalMs = minIntervalMs;
  }

  /** Run ``work`` once everything queued before it has finished, failed or not. */
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#tail.then(work);
    this.#tail = run.catch(() => undefined);
    return run;
  }

  /** Wait until the next request may go out; call right before each request. */
  async wait(): Promise<void> {
    const delay = this.#last + this.#minIntervalMs - this.#clock.now();
    if (delay > 0) {
      await this.#clock.sleep(delay);
    }
    this.#last = this.#clock.now();
  }
}
