/**
 * Reads a billing budget notification out of a Pub/Sub push envelope.
 *
 * Accepts exactly what the Python server accepted: strict base64 with correct padding, and
 * amounts as JSON numbers or as the strings Python's ``float()`` reads.
 */
import { fromUtf8 } from "../../crypto/base64.ts";

export interface Notification {
  cost: number;
  budget: number;
  currency: string;
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const DIGITS = String.raw`\d(?:_?\d)*`;
const DECIMAL = new RegExp(
  String.raw`^[+-]?(?:${DIGITS}(?:\.(?:${DIGITS})?)?|\.${DIGITS})(?:[eE][+-]?${DIGITS})?$`,
);
const SPECIAL = /^([+-]?)(nan|inf|infinity)$/i;

/** Cost, budget and currency from the push ``body``; null if it is not a budget notification. */
export function parseNotification(body: Uint8Array): Notification | null {
  try {
    const envelope: unknown = JSON.parse(fromUtf8(body));
    const notice: unknown = JSON.parse(fromUtf8(base64(field(field(envelope, "message"), "data"))));
    return {
      cost: toFloat(field(notice, "costAmount")),
      budget: toFloat(field(notice, "budgetAmount")),
      currency: String(field(notice, "currencyCode")),
    };
  } catch {
    return null;
  }
}

/** ``value[key]`` of a JSON object; throws for a missing key or anything but an object. */
function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(`not an object with ${key}`);
  }
  if (!Object.hasOwn(value, key)) {
    throw new TypeError(`no ${key}`);
  }
  return (value as Record<string, unknown>)[key];
}

function base64(value: unknown): Uint8Array {
  if (typeof value !== "string" || !BASE64.test(value)) {
    throw new TypeError("not base64");
  }
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

/** ``value`` as Python's ``float()`` reads it; throws where Python raises. */
export function toFloat(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (typeof value !== "string") {
    throw new TypeError("not a number");
  }
  const text = value.trim();
  const special = SPECIAL.exec(text);
  if (special !== null) {
    const magnitude = special[2]?.toLowerCase() === "nan" ? Number.NaN : Number.POSITIVE_INFINITY;
    return special[1] === "-" ? -magnitude : magnitude;
  }
  if (!DECIMAL.test(text)) {
    throw new TypeError("not a number");
  }
  return Number(text.replaceAll("_", ""));
}
