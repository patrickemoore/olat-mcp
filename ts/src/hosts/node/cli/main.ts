/** The ``olat-mcp`` command line on Node. */
import { VERSION } from "../../../version.ts";
import { type Command, parseArgs, USAGE, type UsageError } from "./args.ts";
import type { CliDeps } from "./deps.ts";
import { login, logout } from "./login.ts";
import { serveHttp, serveStdio } from "./serve.ts";

/** Run the command line ``argv``; resolves to the exit code once the command has started. */
export async function run(argv: string[], deps: CliDeps): Promise<number> {
  let command: Command;
  try {
    command = parseArgs(argv);
  } catch (error) {
    deps.stderr(`olat-mcp: ${(error as UsageError).message}\n${USAGE}`);
    return 2;
  }
  try {
    return await dispatch(command, deps);
  } catch (error) {
    deps.stderr(`olat-mcp: ${explain(error)}\n`);
    return 1;
  }
}

async function dispatch(command: Command, deps: CliDeps): Promise<number> {
  switch (command.name) {
    case "version":
      deps.stdout(`olat-mcp ${VERSION}\n`);
      return 0;
    case "help":
      deps.stdout(USAGE);
      return 0;
    case "serve":
      await (command.http ? serveHttp(deps.env) : serveStdio(deps));
      return 0;
    case "login":
      return login(command.to, command.timeoutSeconds, deps);
    case "logout":
      return logout(command.to, deps);
  }
}

/** A one-line message for ``error``. */
export function explain(error: unknown): string {
  return error instanceof Error ? error.message || error.name : String(error);
}
