/** Parser for OLAT's iCal calendar feed (only the fields the tools show). */

/** One event of the iCal feed. Times are kept as iCal strings. */
export interface CalendarEvent {
  summary: string;
  start: string;
  end: string;
  location: string;
  description: string;
}

/** Parse the VEVENTs of an iCal feed. */
export function parseIcal(text: string): CalendarEvent[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events: CalendarEvent[] = [];
  let fields: Map<string, string> | null = null;
  for (const line of unfolded.split(/\r\n|\r|\n/)) {
    if (line === "BEGIN:VEVENT") {
      fields = new Map();
    } else if (line === "END:VEVENT" && fields) {
      events.push(toEvent(fields));
      fields = null;
    } else if (fields && line.includes(":")) {
      const colon = line.indexOf(":");
      fields.set(line.slice(0, colon).split(";")[0] ?? "", unescapeText(line.slice(colon + 1)));
    }
  }
  return events;
}

function toEvent(fields: Map<string, string>): CalendarEvent {
  return {
    summary: fields.get("SUMMARY") ?? "",
    start: fields.get("DTSTART") ?? "",
    end: fields.get("DTEND") ?? "",
    location: fields.get("LOCATION") ?? "",
    description: fields.get("DESCRIPTION") ?? "",
  };
}

function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_, char: string) =>
    char === "n" || char === "N" ? "\n" : char,
  );
}
