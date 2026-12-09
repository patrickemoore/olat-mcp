import { expect, test } from "vitest";
import { joinedText, parseHtml, text } from "../../../src/client/parsing/html.ts";
import { columns, formEvent, number } from "../../../src/client/parsing/text.ts";

test("text collapses whitespace across elements", () => {
  const root = parseHtml("<!DOCTYPE html><div> a <b>b</b>\n<i>c</i></div>");
  expect(text(root)).toBe("a b c");
  expect(text(null)).toBe("");
  expect(joinedText(root, "|", true)).toBe("a|b||c");
});

test("number", () => {
  expect(number("12 new")).toBe(12);
  expect(number("none")).toBe(0);
});

test("form event", () => {
  const root = parseHtml(
    "<a onclick=\"o_XHREvent('/auth/1/',true,true,'taid','1')\">c</a>" +
      "<a onclick='' href=\"javascript:o_ffXHREvent('f','x','u','y','2',1,1,1,1,'select','0')\">f</a>",
  );
  const [component, form] = root.querySelectorAll("a");
  expect(formEvent(component)).toBeNull();
  expect(formEvent(form)?.params).toEqual({ select: "0" });
  expect(formEvent(null)).toBeNull();
});

test("columns skip headers without a column class and missing cells", () => {
  const table = parseHtml(
    "<table><thead><tr><th>x</th><th class='o_col_a'>A</th><th class='o_col_b'>B</th></tr></thead>" +
      "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>",
  );
  const row = table.querySelector("tbody tr");
  const found = row ? columns(table, row) : new Map();
  expect([...found].map(([name, cell]) => [name, text(cell)])).toEqual([["o_col_a", "2"]]);
});
