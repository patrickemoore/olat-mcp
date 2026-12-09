/** A small HTML to Markdown converter, enough for OLAT pages and forum posts. */

import { type HTMLElement, type Node, NodeType } from "node-html-parser";
import { tagOf } from "./html.ts";

const SKIP = new Set(
  "head title script style noscript template button form select input svg".split(" "),
);
const BLOCK = new Set(["p", "div", "section", "article", "table", "pre", "blockquote"]);
const MARKS: Record<string, string> = { strong: "**", b: "**", em: "*", i: "*", code: "`" };
const HEADING = /^h[1-6]$/;

type Handler = (node: HTMLElement, inner: string, depth: number) => string;

/** Convert ``node`` and its children to Markdown, resolving links against ``baseUrl``. */
export function toMarkdown(node: HTMLElement, baseUrl: string): string {
  const markdown = new Converter(baseUrl).convert(node, 0);
  return markdown
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

class Converter {
  readonly #baseUrl: string;
  readonly #handlers: Record<string, Handler> = {
    a: (node, inner) => this.#link(node, inner),
    li: item,
    tr: (node, _inner, depth) => this.#row(node, depth),
    img: (node) => (node.getAttribute("alt") ? `[image: ${node.getAttribute("alt")}]` : ""),
    br: () => "\n",
  };

  constructor(baseUrl: string) {
    this.#baseUrl = baseUrl;
  }

  convert(node: Node, depth: number): string {
    if (node.nodeType === NodeType.TEXT_NODE) {
      return node.text.replace(/\s+/g, " ");
    }
    const tag = tagOf(node);
    if (node.nodeType !== NodeType.ELEMENT_NODE || SKIP.has(tag)) {
      return "";
    }
    const inner = this.#children(node, depth + (tag === "ul" || tag === "ol" ? 1 : 0));
    const element = node as HTMLElement;
    const handler = Object.hasOwn(this.#handlers, tag) ? this.#handlers[tag] : undefined;
    if (handler) {
      return handler(element, inner, depth);
    }
    if (HEADING.test(tag)) {
      return `\n\n${"#".repeat(Number(tag[1]))} ${inner.trim()}\n\n`;
    }
    const mark = Object.hasOwn(MARKS, tag) ? MARKS[tag] : undefined;
    if (mark && inner.trim()) {
      return `${mark}${inner.trim()}${mark}`;
    }
    return wrap(tag, inner);
  }

  #children(node: Node, depth: number): string {
    return node.childNodes.map((child) => this.convert(child, depth)).join("");
  }

  #link(node: HTMLElement, inner: string): string {
    const href = node.getAttribute("href") ?? "";
    if (href && !href.startsWith("javascript:") && !href.startsWith("#") && inner.trim()) {
      return `[${inner.trim()}](${resolve(href, this.#baseUrl)})`;
    }
    return inner;
  }

  #row(node: HTMLElement, depth: number): string {
    const cells = node
      .querySelectorAll("td, th")
      .map((cell) => this.#children(cell, depth).trim().replaceAll("|", "\\|"));
    return `\n| ${cells.join(" | ")} |`;
  }
}

function wrap(tag: string, inner: string): string {
  if (BLOCK.has(tag)) {
    return `\n\n${inner}\n\n`;
  }
  return tag === "ul" || tag === "ol" ? `${inner}\n` : inner;
}

function item(node: HTMLElement, inner: string, depth: number): string {
  const bullet = node.parentNode && tagOf(node.parentNode) === "ol" ? "1." : "-";
  return `\n${"  ".repeat(Math.max(depth - 1, 0))}${bullet} ${inner.trim()}`;
}

function resolve(href: string, base: string): string {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}
