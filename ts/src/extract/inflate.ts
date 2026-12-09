import { Inflate } from "fflate";
import { notAPackage } from "./zip.ts";

const INPUT_CHUNK = 4096;

/** Inflate ``raw``, stopping soon after ``cap`` bytes so a lying size can't run long. */
export function inflate(raw: Uint8Array, cap: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const inflater = new Inflate((chunk) => {
    chunks.push(chunk);
    total += chunk.length;
  });
  try {
    for (let at = 0; at < raw.length && total < cap; at += INPUT_CHUNK) {
      inflater.push(raw.subarray(at, at + INPUT_CHUNK), at + INPUT_CHUNK >= raw.length);
    }
  } catch {
    throw notAPackage();
  }
  return join(chunks, Math.min(total, cap));
}

function join(chunks: readonly Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk.subarray(0, length - at), at);
    at += Math.min(chunk.length, length - at);
  }
  return out;
}
