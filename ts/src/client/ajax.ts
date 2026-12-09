/** Firing allow-listed OLAT UI events: where to post and what. */

import { OlatError, quoted, ReadOnlyViolationError } from "./errors.ts";
import type { FormEvent, UiEvent } from "./events.ts";
import { parseHtml } from "./parsing/html.ts";
import { assertReadOnly } from "./read-only.ts";

const CSRF = /'_csrf','([^']+)'/;
/** Where and what to post to fire an event. */
export interface EventRequest {
  action: string;
  data: Record<string, string>;
}

/** Check ``event`` and return the URL and form data that fire it from ``pageHtml``. */
export function eventRequest(pageHtml: string, event: UiEvent): EventRequest {
  assertReadOnly(event);
  let request: EventRequest;
  if (event.kind === "component") {
    const csrf = event.params._csrf || CSRF.exec(pageHtml)?.[1] || "";
    request = { action: event.url, data: { ...event.params, _csrf: csrf } };
  } else {
    request = formRequest(pageHtml, event);
  }
  if (!request.action.startsWith("/auth/")) {
    throw new ReadOnlyViolationError(`unexpected event target ${quoted(request.action)}`);
  }
  return request;
}

function formRequest(pageHtml: string, event: FormEvent): EventRequest {
  const form = parseHtml(pageHtml)
    .querySelectorAll("form")
    .find((f) => f.getAttribute("id") === event.formId);
  if (!form) {
    throw new OlatError(`form ${event.formId} not found on the page`);
  }
  const csrf = form.querySelector("input[name=_csrf]");
  const data = {
    _csrf: csrf?.getAttribute("value") || "",
    dispatchuri: event.dispatchUri,
    dispatchevent: event.dispatchEvent,
    ...event.params,
  };
  return { action: form.getAttribute("action") || "", data };
}
