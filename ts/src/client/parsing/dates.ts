/** Dates as OLAT prints them, in Zurich time. */

const HOUR = 3_600_000;
// English UI: 12/9/2026, 2:00 PM. German UI: 09.12.2026 14:00.
const US = /(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)?/i;
const EU = /(\d{1,2})\.(\d{1,2})\.(\d{4}),?\s+(\d{1,2}):(\d{2})/;

/** The first date and time in ``value``, read as Zurich time, or null if there is none. */
export function parseDate(value: string): Date | null {
  const us = US.exec(value);
  const eu = us ? null : EU.exec(value);
  if (!(us || eu)) {
    return null;
  }
  const [month, day, year, hour, minute] = (us ?? eu)?.slice(1, 6).map(Number) ?? [];
  const [m, d] = us ? [month, day] : [day, month];
  return zurichTime(year ?? 0, m ?? 0, d ?? 0, clockHour(hour ?? 0, us?.[6]), minute ?? 0);
}

function clockHour(hour: number, meridiem: string | undefined): number {
  if (!meridiem) {
    return hour;
  }
  return (hour % 12) + (meridiem.toUpperCase() === "PM" ? 12 : 0);
}

/** The instant of a Zurich wall-clock time, or null if there is no such date. */
function zurichTime(year: number, month: number, day: number, hour: number, minute: number) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wall);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23) {
    return null;
  }
  const summer = wall >= lastSunday(year, 2) + 2 * HOUR && wall < lastSunday(year, 9) + 3 * HOUR;
  return new Date(wall - (summer ? 2 : 1) * HOUR);
}

/** Midnight (UTC numbering) of the last Sunday of a month (0 = January). */
function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return last.getTime() - last.getUTCDay() * 24 * HOUR;
}

/** The UTC offset of Zurich at ``date`` in hours: 2 in summer time, else 1. */
export function zurichOffset(date: Date): number {
  const year = date.getUTCFullYear();
  const time = date.getTime();
  // Summer time runs from 01:00 UTC on the last Sunday of March to the one of October.
  return time >= lastSunday(year, 2) + HOUR && time < lastSunday(year, 9) + HOUR ? 2 : 1;
}

/** ``date`` in ISO 8601 as Zurich wall-clock time with its offset, like 2026-12-09T14:00:00+01:00. */
export function zurichIso(date: Date): string {
  const offset = zurichOffset(date);
  const local = new Date(date.getTime() + offset * HOUR).toISOString().slice(0, 19);
  return `${local}+0${offset}:00`;
}
