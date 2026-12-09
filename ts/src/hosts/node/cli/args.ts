/** The command line, parsed by hand: four commands and a few options need no framework. */

export type Command =
  | { name: "version" }
  | { name: "help" }
  | { name: "serve"; http: boolean }
  | { name: "login"; to: string | undefined; timeoutSeconds: number }
  | { name: "logout"; to: string | undefined };

/** The command line is not one this program understands. */
export class UsageError extends Error {
  override name = "UsageError";
}

export const USAGE = `usage: olat-mcp [--version] <command> [options]

commands:
  serve             run the MCP server over stdio (for Claude Desktop on this computer)
  serve --http      serve streamable HTTP on $PORT (Cloud Run)
  login [--to URL] [--timeout SECONDS]
                    sign in to OLAT with edu-ID in a browser (default timeout 600)
  logout [--to URL] delete the stored OLAT session

--to URL is your instance's https:// URL; the session goes there, authorised by the owner
code (after # in the URL, $OLAT_MCP_OWNER_CODE, gcloud, or asked), instead of to this
computer. Without --to the session is kept encrypted in olat-mcp's folder in your user
config directory, readable only by you.
`;

type Spec = Record<string, "flag" | "value">;
type Options = Map<string, string>;

const SPECS: Record<string, Spec> = {
  serve: { "--http": "flag" },
  login: { "--to": "value", "--timeout": "value" },
  logout: { "--to": "value" },
};

/** Parse ``argv`` (without the node and script paths); throws :class:`UsageError`. */
export function parseArgs(argv: string[]): Command {
  const [first, ...rest] = argv;
  if (first === "-V" || first === "--version") {
    return { name: "version" };
  }
  if (first === undefined || first === "-h" || first === "--help" || rest.includes("--help")) {
    return { name: "help" };
  }
  const spec = SPECS[first];
  if (spec === undefined) {
    throw new UsageError(`unknown command: ${first}`);
  }
  return build(first, parseOptions(rest, spec));
}

function build(name: string, options: Options): Command {
  if (name === "serve") {
    return { name, http: options.has("--http") };
  }
  const to = options.get("--to");
  if (name === "logout") {
    return { name, to };
  }
  const timeoutSeconds = Number(options.get("--timeout") ?? "600");
  if (!(timeoutSeconds > 0)) {
    throw new UsageError("--timeout needs a positive number of seconds");
  }
  return { name: "login", to, timeoutSeconds };
}

function parseOptions(args: string[], spec: Spec): Options {
  const options: Options = new Map();
  for (let i = 0; i < args.length; i++) {
    const [flag = "", inline] = (args[i] ?? "").split(/=(.*)/s);
    const kind = spec[flag];
    if (kind === undefined) {
      throw new UsageError(`unknown option: ${flag}`);
    }
    const value = kind === "flag" ? "" : (inline ?? args[++i]);
    if (value === undefined) {
      throw new UsageError(`${flag} needs a value`);
    }
    options.set(flag, value);
  }
  return options;
}
