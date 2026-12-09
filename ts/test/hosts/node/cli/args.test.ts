import { expect, test } from "vitest";
import { parseArgs, UsageError } from "../../../../src/hosts/node/cli/args.ts";

test("version and help", () => {
  expect(parseArgs(["--version"])).toEqual({ name: "version" });
  expect(parseArgs(["-V"])).toEqual({ name: "version" });
  expect(parseArgs([])).toEqual({ name: "help" });
  expect(parseArgs(["-h"])).toEqual({ name: "help" });
  expect(parseArgs(["login", "--help"])).toEqual({ name: "help" });
});

test("serve, with and without --http", () => {
  expect(parseArgs(["serve"])).toEqual({ name: "serve", http: false });
  expect(parseArgs(["serve", "--http"])).toEqual({ name: "serve", http: true });
});

test("login and logout options, separate or after =", () => {
  expect(parseArgs(["login"])).toEqual({ name: "login", to: undefined, timeoutSeconds: 600 });
  expect(parseArgs(["login", "--to", "https://x.run.app#c=d", "--timeout=30"])).toEqual({
    name: "login",
    to: "https://x.run.app#c=d",
    timeoutSeconds: 30,
  });
  expect(parseArgs(["logout", "--to=https://x.run.app"])).toEqual({
    name: "logout",
    to: "https://x.run.app",
  });
});

test("usage errors", () => {
  const cases = [
    [["setup"], "unknown command: setup"],
    [["serve", "--port"], "unknown option: --port"],
    [["logout", "--to"], "--to needs a value"],
    [["login", "--timeout", "soon"], "--timeout needs a positive number of seconds"],
    [["login", "--timeout", "0"], "--timeout needs a positive number of seconds"],
  ] as const;
  for (const [argv, message] of cases) {
    expect(() => parseArgs([...argv])).toThrow(new UsageError(message));
  }
});
