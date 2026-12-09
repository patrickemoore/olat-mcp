/** What the commands need from the outside world, so tests can replace every part of it. */
import { homedir } from "node:os";
import { verify } from "../../../client/auth/verify.ts";
import type { SessionState } from "../../../client/session.ts";
import { captureSession } from "./browser.ts";
import { askHidden } from "./prompt.ts";
import { openUrl, runCommand } from "./system.ts";

export type Env = Record<string, string | undefined>;

export interface CliDeps {
  env: Env;
  platform: NodeJS.Platform;
  home: string;
  stdout(text: string): void;
  stderr(text: string): void;
  /** Ask for a secret on the terminal without echoing it. */
  ask(prompt: string): Promise<string>;
  /** Open ``url`` in the default browser; false if that failed. */
  openUrl(url: string): Promise<boolean>;
  /** Run a program and return its trimmed output, or null if it failed. */
  run(command: string, args: string[]): Promise<string | null>;
  fetch: typeof fetch;
  /** Let the student sign in in a real browser and return the OLAT session. */
  capture(waitSeconds: number): Promise<SessionState>;
  /** Check the session works over plain HTTP; return it with refreshed cookies. */
  verify(state: SessionState): Promise<SessionState>;
}

/** The real world: this process, this computer, lms.uzh.ch. */
export function nodeDeps(): CliDeps {
  return {
    env: process.env,
    platform: process.platform,
    home: homedir(),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    ask: (prompt) => askHidden(prompt, process.stdin, process.stderr),
    openUrl: (url) => openUrl(url, process.platform),
    run: runCommand,
    fetch: (input, init) => fetch(input, init),
    capture: (waitSeconds) => captureSession(waitSeconds),
    verify: (state) => verify(state),
  };
}
