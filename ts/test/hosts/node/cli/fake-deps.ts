/** A :type:`CliDeps` that records output and answers from scripted values. */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cookie, newSession, type SessionState } from "../../../../src/client/session.ts";
import type { CliDeps } from "../../../../src/hosts/node/cli/deps.ts";

export const SIGNED_IN: SessionState = newSession([cookie("JSESSIONID", "abc")], "1234567890");

export interface Fake extends CliDeps {
  out: string[];
  err: string[];
  asked: string[];
  opened: string[];
}

/** Fake deps with a fresh config folder under the system's temporary directory. */
export async function fakeDeps(overrides: Partial<CliDeps> = {}): Promise<Fake> {
  const home = await mkdtemp(join(tmpdir(), "olat-mcp-cli-"));
  const fake: Fake = {
    ...records(),
    env: {},
    platform: "linux",
    home,
    stdout: (text) => fake.out.push(text),
    stderr: (text) => fake.err.push(text),
    ask: async (prompt) => {
      fake.asked.push(prompt);
      return "asked-code";
    },
    openUrl: async (url) => fake.opened.push(url) > 0,
    run: async () => null,
    fetch: async () => new Response(null, { status: 204 }),
    capture: async () => SIGNED_IN,
    verify: async (state) => state,
    ...overrides,
  };
  return fake;
}

function records(): Pick<Fake, "out" | "err" | "asked" | "opened"> {
  return { out: [], err: [], asked: [], opened: [] };
}
