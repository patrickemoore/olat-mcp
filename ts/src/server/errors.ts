/** Errors a tool reports to the model as they are; anything else is masked. */
export class ToolError extends Error {
  override name = "ToolError";
}
