/** Parser for the personal subscription news feed (RSS). */

import { joinedText, parseHtml } from "../parsing/html.ts";

/** One entry of the subscription news feed. */
export interface FeedItem {
  title: string;
  link: string;
  published: Date | null;
  text: string;
}

const ITEM = /<item\b[^>]*>([\s\S]*?)<\/item>/g;
const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

/** Parse the personal RSS feed. */
export function parseRss(xml: string): FeedItem[] {
  return [...xml.matchAll(ITEM)].map((match) => item(match[1] ?? ""));
}

function item(xml: string): FeedItem {
  const date = field(xml, "pubDate");
  const published = date ? new Date(date) : null;
  return {
    title: (field(xml, "title") ?? "").trim(),
    link: (field(xml, "link") ?? "").trim(),
    published: published && !Number.isNaN(published.getTime()) ? published : null,
    text: joinedText(parseHtml(field(xml, "description") ?? ""), " ", true).trim(),
  };
}

/** The text of the first ``tag`` element in ``xml``, or null if there is none. */
function field(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</${tag}>)`).exec(xml);
  return match ? xmlText(match[1] ?? "") : null;
}

/** Character data with CDATA sections unwrapped and entities decoded. */
function xmlText(raw: string): string {
  return raw
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map((part) => (part.startsWith("<![CDATA[") ? part.slice(9, -3) : decode(part)))
    .join("");
}

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (entity, name: string) => {
    if (!name.startsWith("#")) {
      return ENTITIES[name] ?? entity;
    }
    const hex = name[1] === "x" || name[1] === "X";
    const code = hex ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}
