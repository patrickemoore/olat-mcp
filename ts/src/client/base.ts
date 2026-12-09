/** The part of the client every area builds on: the session and the HTTP connection. */

import { SessionExpiredError, ValueError } from "./errors.ts";
import { OlatHttp } from "./http.ts";
import { BASE_URL } from "./safety.ts";
import type { SessionSource } from "./session.ts";
import type { ClientOptions } from "./transport.ts";

export const COURSES_PATH = "/auth/MyCoursesSite/0";
export const DEFAULT_MAX_DOWNLOAD = 200 * 1024 * 1024;
const NUMBER = /^\d+$/;

/** Business path of a course node; ids must be numbers so nothing else can be smuggled in. */
export function nodePath(course: string, node: string): string {
  if (!(NUMBER.test(course) && NUMBER.test(node))) {
    throw new ValueError("course and node ids are numbers");
  }
  return `/auth/RepositoryEntry/${course}/CourseNode/${node}`;
}

/** Public deep link to a course node, for showing to the user. */
export function nodeUrl(course: string, node: string): string {
  return `${BASE_URL}/url/RepositoryEntry/${course}/CourseNode/${node}`;
}

/** Load the session from ``source`` and open HTTP access with it; raise if there is none. */
export async function openHttp(source: SessionSource, options: ClientOptions): Promise<OlatHttp> {
  const state = await source.load();
  if (state === null) {
    throw new SessionExpiredError("no OLAT session stored; sign in first");
  }
  return new OlatHttp(state, options);
}

/** Holds the session for one user; the areas add the actual calls. */
export class ClientBase {
  protected readonly source: SessionSource;
  protected readonly http: OlatHttp;

  constructor(source: SessionSource, http: OlatHttp) {
    this.source = source;
    this.http = http;
  }

  /** Save refreshed cookies. Call when done with the client. */
  async close(): Promise<void> {
    await this.source.save(this.http.state);
  }

  /** Touch the session so it does not idle out. False if it has already expired. */
  async keepAlive(): Promise<boolean> {
    try {
      await this.http.getPage(COURSES_PATH);
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        return false;
      }
      throw error;
    }
    await this.source.save(this.http.state);
    return true;
  }
}
