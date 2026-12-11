/** One OLAT client per tool call, one call at a time, OLAT errors as tool errors. */
import {
  type ClientOptions,
  OlatClient,
  OlatError,
  SessionExpiredError,
  type SessionSource,
  ValueError,
} from "../client/index.ts";
import { ExtractError } from "../extract/index.ts";
import { ToolError } from "./errors.ts";
import { savingChanges } from "./saving.ts";

export const SIGN_IN_AGAIN =
  "The OLAT session has ended or was never stored. OLAT allows one sign-in at a time, so " +
  "signing in to OLAT anywhere else (another browser, a phone) ends it. Sign in to " +
  "lms.uzh.ch in the browser that has the olat-mcp extension, which sends the session to " +
  "your instance, or run `olat-mcp login` on your computer. Then try again.";

/** Whether the stored session still works, and when the student signed in. */
export interface Status {
  signedIn: boolean;
  signedInAt: string | null;
}

/** Opens the stored OLAT session for each tool call, one call at a time. */
export class OlatSession {
  readonly #source: SessionSource;
  readonly #options: ClientOptions;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(store: SessionSource, options: ClientOptions = {}) {
    this.#source = savingChanges(store);
    this.#options = options;
  }

  /** Run ``use`` with a client, turning OLAT errors into tool errors. */
  async open<T>(use: (olat: OlatClient) => Promise<T>): Promise<T> {
    try {
      return await this.#client(use);
    } catch (error) {
      throw toolError(error);
    }
  }

  /** Touch the OLAT session so it does not idle out. False if there is none any more. */
  async keepAlive(): Promise<boolean> {
    try {
      return await this.#client((olat) => olat.keepAlive());
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        return false;
      }
      throw error;
    }
  }

  /** Whether the stored session still works, and when the student signed in. */
  async status(): Promise<Status> {
    const signedIn = await this.keepAlive();
    const state = await this.#source.load();
    return { signedIn, signedInAt: state?.signedInAt ?? null };
  }

  #client<T>(use: (olat: OlatClient) => Promise<T>): Promise<T> {
    const run = async () => {
      const olat = await OlatClient.open(this.#source, this.#options);
      try {
        return await use(olat);
      } finally {
        await olat.close();
      }
    };
    const result = this.#queue.then(run, run);
    this.#queue = result.catch(() => undefined);
    return result;
  }
}

function toolError(error: unknown): unknown {
  if (error instanceof SessionExpiredError) {
    return new ToolError(SIGN_IN_AGAIN);
  }
  const known = [OlatError, ValueError, ExtractError, ToolError];
  return known.some((kind) => error instanceof kind)
    ? new ToolError((error as Error).message)
    : error;
}

/** The key of ``course``, given as a key or as words from its title. */
export async function courseKey(olat: OlatClient, course: string): Promise<string> {
  const trimmed = course.trim();
  return /^\d+$/.test(trimmed) ? trimmed : (await olat.findCourse(trimmed)).key;
}
