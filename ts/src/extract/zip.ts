import { ExtractError } from "./errors.ts";

/** One file in a zip package, as listed in its central directory. */
export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
  /** Where the next directory record starts. */
  next: number;
}

const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const MAX_COMMENT = 0xffff;

/** The files of a zip package by name, read from its central directory. */
export function listEntries(data: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = new Map<string, ZipEntry>();
  for (let i = 0; i < count; i++) {
    const entry = readEntry(view, data, at);
    entries.set(entry.name, entry);
    at = entry.next;
  }
  return entries;
}

function findEnd(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - 22 - MAX_COMMENT);
  for (let at = view.byteLength - 22; at >= lowest; at--) {
    if (view.getUint32(at, true) === END_SIGNATURE) {
      return at;
    }
  }
  throw notAPackage();
}

function readEntry(view: DataView, data: Uint8Array, at: number): ZipEntry {
  if (at + 46 > view.byteLength || view.getUint32(at, true) !== ENTRY_SIGNATURE) {
    throw notAPackage();
  }
  const nameLength = view.getUint16(at + 28, true);
  return {
    name: new TextDecoder().decode(data.subarray(at + 46, at + 46 + nameLength)),
    method: view.getUint16(at + 10, true),
    compressedSize: view.getUint32(at + 20, true),
    size: view.getUint32(at + 24, true),
    offset: view.getUint32(at + 42, true),
    next: at + 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true),
  };
}

/** The error for bytes that are not an Office file. */
export function notAPackage(): ExtractError {
  return new ExtractError("not a readable Office file");
}
