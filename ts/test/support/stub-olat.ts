/** A stand-in for OlatClient, so the tool tests need no HTML or network. */
import { vi } from "vitest";
import { OlatClient } from "../../src/client/index.ts";
import type { ServerDeps } from "../../src/server/app.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SeenStore } from "../../src/storage/seen.ts";
import { memorySource, signedIn } from "../client/helpers.ts";
import { connect } from "./mcp.ts";
import { answers } from "./stub-answers.ts";

export { COURSE, TREE } from "./stub-answers.ts";

/** Answers every client call with canned data, records it, and can be told to fail. */
export class StubOlat {
  readonly answers = answers();
  readonly calls: [string, unknown[]][] = [];
  fail: Error | null = null;

  /** Make OlatClient.open hand out this stub (or throw ``fail`` if it is a session error). */
  install(): this {
    vi.spyOn(OlatClient, "open").mockImplementation(async () => this.client());
    return this;
  }

  client(): OlatClient {
    const method =
      (name: string) =>
      async (...args: unknown[]) => {
        if (name !== "close") {
          this.calls.push([name, args]);
        }
        if (this.fail !== null && name !== "close") {
          throw this.fail;
        }
        return this.answers[name];
      };
    // "then" stays undefined so the client is not mistaken for a promise.
    const get = (_: object, name: string | symbol) =>
      name === "then" ? undefined : method(String(name));
    return new Proxy({}, { get }) as OlatClient;
  }

  /** The names of the calls made, in order. */
  get names(): string[] {
    return this.calls.map(([name]) => name);
  }
}

/** Server dependencies around a signed-in memory session. */
export function stubDeps(extra: Partial<ServerDeps> = {}): ServerDeps {
  return {
    session: memorySource(signedIn()),
    seen: new SeenStore(new MemoryStore()),
    baseUrl: "https://olat-mcp.test",
    now: () => new Date("2026-12-09T12:00:00Z"),
    ...extra,
  };
}

/** A stub installed for OlatClient.open and an MCP client for a server using it. */
export async function stubbed(extra: Partial<ServerDeps> = {}) {
  const olat = new StubOlat().install();
  return { olat, mcp: await connect(stubDeps(extra)) };
}
