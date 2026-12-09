/** A file whose text can't be read: an unsupported type, a broken file or one too large. */
export class ExtractError extends Error {
  override name = "ExtractError";
}
