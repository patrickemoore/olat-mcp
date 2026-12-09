import { ExtractError } from "./errors.ts";
import { inflate } from "./inflate.ts";
import { listEntries, notAPackage, type ZipEntry } from "./zip.ts";

/** Limits on what an Office file may unpack to, which stop zip bombs. */
export const limits = {
  /** Per part, after decompression. */
  maxXmlBytes: 20 * 1024 * 1024,
  /** All slides or sheets together, so many of them can't add up. */
  maxTotalBytes: 50 * 1024 * 1024,
  /** Slides or sheets. */
  maxParts: 1000,
};

const LOCAL_SIGNATURE = 0x04034b50;

/** An Office file, which is a zip package, with its parts read on demand. */
export class Package {
  readonly #data: Uint8Array;
  readonly #entries: Map<string, ZipEntry>;

  constructor(data: Uint8Array) {
    this.#data = data;
    this.#entries = listEntries(data);
  }

  /** The names of all parts. */
  get names(): string[] {
    return [...this.#entries.keys()];
  }

  /** Refuse too many slides or sheets, or too much XML in them together. */
  checkParts(names: readonly string[]): void {
    if (names.length > limits.maxParts) {
      throw new ExtractError(`more than ${limits.maxParts} slides or sheets`);
    }
    const total = names.reduce((sum, name) => sum + (this.#entries.get(name)?.size ?? 0), 0);
    if (total > limits.maxTotalBytes) {
      throw new ExtractError("the file is too large to read");
    }
  }

  /** One XML part as text, refusing parts that unpack too large. */
  read(name: string): string {
    const entry = this.#entries.get(name);
    if (entry === undefined) {
      throw new ExtractError(`not a readable Office file: ${name} is missing`);
    }
    if (entry.size > limits.maxXmlBytes) {
      throw new ExtractError(`${name} is too large to read`);
    }
    return new TextDecoder().decode(this.#unpack(entry, limits.maxXmlBytes + 1));
  }

  #unpack(entry: ZipEntry, cap: number): Uint8Array {
    const view = new DataView(this.#data.buffer, this.#data.byteOffset, this.#data.byteLength);
    if (
      entry.offset + 30 > view.byteLength ||
      view.getUint32(entry.offset, true) !== LOCAL_SIGNATURE
    ) {
      throw notAPackage();
    }
    const start =
      entry.offset +
      30 +
      view.getUint16(entry.offset + 26, true) +
      view.getUint16(entry.offset + 28, true);
    const raw = this.#data.subarray(start, start + entry.compressedSize);
    if (entry.method === 0) {
      return raw.subarray(0, cap);
    }
    if (entry.method !== 8) {
      throw notAPackage();
    }
    return inflate(raw, cap);
  }
}
