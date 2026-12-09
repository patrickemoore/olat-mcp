/** Parsing HTML and reading text from it. */

import { type HTMLElement, type Node, NodeType, parse } from "node-html-parser";

const DOCTYPE = /^\s*<!doctype[^>]*>/i;
const OPTIONS = { blockTextElements: { script: true, noscript: true, style: true } };

/** Parse an HTML page or fragment. */
export function parseHtml(html: string): HTMLElement {
  return parse(html.replace(DOCTYPE, ""), OPTIONS);
}

/** The lower-case tag name of an element ("" for the document root). */
export function tagOf(node: Node): string {
  return (node.rawTagName ?? "").toLowerCase();
}

/** The text nodes under ``node``, in document order, decoded. */
function textNodes(node: Node, out: string[]): string[] {
  if (node.nodeType === NodeType.TEXT_NODE) {
    out.push(node.text);
  }
  for (const child of node.childNodes) {
    textNodes(child, out);
  }
  return out;
}

/** The texts of ``node`` joined by ``separator``, each one trimmed first if ``strip``. */
export function joinedText(node: Node, separator: string, strip = false): string {
  const parts = textNodes(node, []);
  return (strip ? parts.map((part) => part.trim()) : parts).join(separator);
}

/** The text of ``node`` with whitespace collapsed ("" for none). */
export function text(node: Node | null | undefined): string {
  return node ? joinedText(node, " ").replace(/\s+/g, " ").trim() : "";
}
