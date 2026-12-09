/** Reading a secret from the terminal without echoing it, with nothing but the input stream. */
import type { Readable, Writable } from "node:stream";

export type Input = Readable & { isTTY?: boolean; setRawMode?: (raw: boolean) => unknown };

const ENTER = new Set(["\r", "\n"]);
const CTRL_C = "\u0003";
const BACKSPACE = new Set(["\u007f", "\b"]);

/** Write ``prompt`` to ``output`` and read one line from ``input`` without showing it. */
export function askHidden(prompt: string, input: Input, output: Writable): Promise<string> {
  output.write(prompt);
  const raw = input.isTTY === true;
  input.setRawMode?.(raw);
  return new Promise((resolve, reject) => {
    const onData = lineReader((line) => {
      input.off("data", onData);
      if (raw) {
        input.setRawMode?.(false);
      }
      input.pause();
      output.write("\n");
      if (line === null) {
        reject(new Error("cancelled"));
      } else {
        resolve(line);
      }
    });
    input.on("data", onData).resume();
  });
}

/** A data listener that collects typed characters and calls ``done`` once, at the line's end. */
function lineReader(done: (line: string | null) => void): (chunk: Buffer | string) => void {
  let text = "";
  return (chunk) => {
    for (const char of chunk.toString()) {
      const next = step(text, char);
      if (typeof next !== "string") {
        done(next.done);
        return;
      }
      text = next;
    }
  };
}

/** The text after typing ``char``, or what the line ended with (null when cancelled). */
function step(text: string, char: string): string | { done: string | null } {
  if (ENTER.has(char)) {
    return { done: text };
  }
  if (char === CTRL_C) {
    return { done: null };
  }
  return BACKSPACE.has(char) ? text.slice(0, -1) : text + char;
}
