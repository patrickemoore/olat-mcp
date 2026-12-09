/**
 * Document ids for search and fetch.
 *
 * ``KEY`` is a course, ``KEY/NODE`` a course node, ``KEY/NODE/file/PATH`` a file in a folder
 * node and ``KEY/NODE/thread/N`` the Nth thread of a forum. Keys, nodes and thread numbers must
 * be digits, and file paths are checked again by the client, so fetch can't be steered anywhere
 * else.
 */
import { quoted } from "../../client/errors.ts";
import { ValueError } from "../../client/index.ts";

const ID = /^(\d+)(?:\/(\d+)(?:\/file\/(\S(?:[\s\S]*\S)?)|\/thread\/(\d+))?)?$/;

/** A course, one node of it, or a file or forum thread inside a node. */
export interface DocId {
  course: string;
  node?: string;
  file?: string;
  thread?: number;
}

/** The id as search hands it out. */
export function formatId(doc: DocId): string {
  if (doc.node === undefined) {
    return doc.course;
  }
  if (doc.file !== undefined) {
    return `${doc.course}/${doc.node}/file/${doc.file}`;
  }
  if (doc.thread !== undefined) {
    return `${doc.course}/${doc.node}/thread/${doc.thread}`;
  }
  return `${doc.course}/${doc.node}`;
}

/** Read an id that search returned; raise {@link ValueError} if ``text`` is not one. */
export function parseId(text: string): DocId {
  const match = ID.exec(text.trim());
  if (match === null) {
    throw new ValueError(`not a document id from search: ${quoted(text)}`);
  }
  const [, course = "", node, file, thread] = match;
  return {
    course,
    ...(node === undefined ? {} : { node }),
    ...(file === undefined ? {} : { file }),
    ...(thread === undefined ? {} : { thread: Number(thread) }),
  };
}
