/**
 * OLAT UI events and the read-only allow-list.
 *
 * OpenOLAT renders most clicks as ``o_XHREvent(...)`` or ``o_ffXHREvent(...)`` calls in
 * ``onclick``/``href`` attributes. The client never fires arbitrary events: each one is
 * checked against a short allow-list of events that only change what is displayed.
 */

const TOKEN = /\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([^,()'"\s]+))\s*([,)])/y;

/** A flexi-form event (``o_ffXHREvent``), posted to the form's action URL. */
export interface FormEvent {
  kind: "form";
  formId: string;
  dispatchUri: string;
  dispatchEvent: string;
  params: Record<string, string>;
}

/** A component event (``o_XHREvent``), posted to a component URL. */
export interface ComponentEvent {
  kind: "component";
  url: string;
  params: Record<string, string>;
}

export type UiEvent = FormEvent | ComponentEvent;

/** The arguments of the first ``fn(...)`` call in ``source`` as strings. */
export function jsArgs(source: string, fn: string): string[] | null {
  const start = source.indexOf(`${fn}(`);
  if (start < 0) {
    return null;
  }
  TOKEN.lastIndex = start + fn.length + 1;
  const args: string[] = [];
  for (let match = TOKEN.exec(source); match; match = TOKEN.exec(source)) {
    const [, single, double, bare = "", end] = match;
    const inQuotes = single ?? double;
    args.push(inQuotes === undefined ? bare : inQuotes.replace(/\\(.)/g, "$1"));
    if (end === ")") {
      break;
    }
  }
  return args;
}

function pairs(values: string[]): Record<string, string> {
  const entries: [string, string][] = [];
  for (let i = 0; i + 1 < values.length; i += 2) {
    entries.push([values[i] ?? "", values[i + 1] ?? ""]);
  }
  return Object.fromEntries(entries);
}

/** Parse an ``onclick``/``href`` attribute into an event, if it holds one. */
export function parseEvent(source: string | null | undefined): UiEvent | null {
  if (!source) {
    return null;
  }
  const form = jsArgs(source, "o_ffXHREvent");
  if (form && form.length >= 5) {
    const [formId = "", , dispatchUri = "", , dispatchEvent = ""] = form;
    return { kind: "form", formId, dispatchUri, dispatchEvent, params: pairs(form.slice(9)) };
  }
  const component = jsArgs(source, "o_XHREvent");
  if (component?.length) {
    return { kind: "component", url: component[0] ?? "", params: pairs(component.slice(3)) };
  }
  return null;
}
