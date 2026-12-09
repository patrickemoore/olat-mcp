import { PassThrough } from "node:stream";
import { expect, test } from "vitest";
import { askHidden, type Input } from "../../../../src/hosts/node/cli/prompt.ts";

function streams(tty: boolean) {
  const input: PassThrough & Input = Object.assign(new PassThrough(), { isTTY: tty });
  const modes: boolean[] = [];
  if (tty) {
    input.setRawMode = (raw: boolean) => modes.push(raw);
  }
  const output = new PassThrough();
  const written: string[] = [];
  output.on("data", (chunk: Buffer) => written.push(chunk.toString()));
  return { input, output, modes, written };
}

test("reads a line without echoing it, in raw mode on a terminal", async () => {
  const { input, output, modes, written } = streams(true);
  const answer = askHidden("Owner code: ", input, output);
  input.write("secrex\u007ft");
  input.write("\rignored");
  expect(await answer).toBe("secret");
  expect(modes).toEqual([true, false]);
  expect(written.join("")).toBe("Owner code: \n");
});

test("reads piped input up to the newline", async () => {
  const { input, output } = streams(false);
  const answer = askHidden("? ", input, output);
  input.write("piped\n");
  expect(await answer).toBe("piped");
});

test("Ctrl-C cancels", async () => {
  const { input, output } = streams(true);
  const answer = askHidden("? ", input, output);
  input.write("ab\u0003");
  await expect(answer).rejects.toThrow("cancelled");
});
