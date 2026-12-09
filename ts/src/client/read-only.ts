/**
 * The read-only allow-list: the only UI events the client ever fires.
 *
 * Each one only changes what is displayed: a tab, a thread, a download button.
 */

import { quoted, ReadOnlyViolationError } from "./errors.ts";
import type { UiEvent } from "./events.ts";

const DIGITS = /^\d+$/;
/** Each entry: the one parameter the event carries and a pattern for its value. */
const ALLOWED_FORM_EVENTS: Record<string, RegExp> = {
  download: DIGITS, // download button of a folder row
  select: DIGITS, // open a forum thread from the thread table
  tab: /^(My|Closed|Favorits)$/, // tabs on the course list
};
const ALLOWED_COMPONENT_EVENTS: Record<string, RegExp> = {
  taid: DIGITS, // tabs on the subscriptions page (to show the personal RSS feed URL)
  cid: /^run\.download$/, // download button of a document node
};

/** Raise unless ``event`` is on the read-only allow-list. */
export function assertReadOnly(event: UiEvent): void {
  const allowed = event.kind === "component" ? ALLOWED_COMPONENT_EVENTS : ALLOWED_FORM_EVENTS;
  const params = Object.entries(event.params).filter(([key]) => key !== "_csrf");
  const [only] = params;
  if (params.length === 1 && only && Object.hasOwn(allowed, only[0])) {
    if (allowed[only[0]]?.test(only[1])) {
      return;
    }
  }
  const names = params
    .map(([key]) => key)
    .sort()
    .map(quoted);
  const message = `${event.kind} event [${names.join(", ")}] is not on the read-only allow-list`;
  throw new ReadOnlyViolationError(message);
}
