/** Helpers shared by the page parsers. */

import type { HTMLElement } from "node-html-parser";
import { type FormEvent, parseEvent } from "../events.ts";

/** The first whole number in ``value``, or 0. */
export function number(value: string): number {
  const digits = /\d+/.exec(value);
  return digits ? Number(digits[0]) : 0;
}

/** The flexi-form event an element fires when clicked, if any. */
export function formEvent(node: HTMLElement | null | undefined): FormEvent | null {
  if (!node) {
    return null;
  }
  const event = parseEvent(node.getAttribute("onclick") || node.getAttribute("href"));
  return event?.kind === "form" ? event : null;
}

/** Map each cell of ``row`` to the ``o_col_*`` class of its column header. */
export function columns(table: HTMLElement, row: HTMLElement): Map<string, HTMLElement> {
  const names = table
    .querySelectorAll("thead th")
    .map(
      (th) =>
        (th.getAttribute("class") ?? "").split(/\s+/).find((c) => c.startsWith("o_col_")) ?? "",
    );
  const cells = row.querySelectorAll("td");
  const result = new Map<string, HTMLElement>();
  names.forEach((name, i) => {
    const cell = cells[i];
    if (name && cell) {
      result.set(name, cell);
    }
  });
  return result;
}
