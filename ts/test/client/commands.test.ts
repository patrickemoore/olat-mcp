import { expect, test } from "vitest";
import { commandHtml, commandRedirect, parseCommands } from "../../src/client/commands.ts";
import { fixture } from "./helpers.ts";

test("plain JSON", () => {
  expect(parseCommands(' {"cmds": []}')).toEqual({ cmds: [] });
});

test("wrapped in HTML", () => {
  const commands = parseCommands(fixture("wrapped.html"));
  expect(commandRedirect(commands)).toBe("/m/0a1b2c3d/");
  expect(commands.documentTitle).toBe("Example; {not the end}");
});

test.each(["<html>oops</html>", "<script>var r = 5;</script>", "{oops", '{"a": "\\"}', "{]"])(
  "%s is not commands",
  (body) => {
    expect(() => parseCommands(body)).toThrow(/AJAX/);
  },
);

test("command redirect absent", () => {
  expect(commandRedirect({ cmds: [{ cmd: 5, cda: {} }, { cmd: 2 }, "x"] })).toBeNull();
  expect(commandRedirect({})).toBeNull();
});

test("command html joins redraw fragments", () => {
  const cmds = [
    { cmd: 2, cda: { cps: [{ hfrag: "<p>a</p>" }, {}] } },
    { cmd: 2 },
    { cmd: 2, cda: 1 },
  ];
  expect(commandHtml({ cmds })).toBe("<p>a</p>\n");
});
