/** Ids, URLs and file contents of the fake student account. All of it is made up. */
import { pdf, xlsx } from "../../extract/samples.ts";

export const BASE = "https://lms.uzh.ch";
export const HOME_ID = "4242";
const USER = "ada-example";
const TOKEN = "test-token";
export const RSS_URL = `${BASE}/rss/personal/${USER}/${TOKEN}/olat.rss`;
export const ICAL_URL = `${BASE}/ical/user/${USER}/${TOKEN}.ics`;

/** The session cookie the store starts with, and the one every page refreshes it to. */
export const SESSION_COOKIE = "test-session";
export const FRESH_COOKIE = "test-session-2";

export const COURSE = "1001";
export const OTHER_COURSE = "1002";
export const FINISHED_COURSE = "1003";
// Menu of COURSE: 10 root > 11 page, 12 structure (> 21, 22 collapsed), 13 folder, 14 forum.
export const ROOT = "10";
export const PAGE = "11";
export const PROJECT = "12";
export const FOLDER = "13";
export const FORUM = "14";
export const PROJECT_CHILDREN = ["21", "22"];
/** A document node (one file shown on its own), not in the menu. */
export const DOCUMENT = "15";
/** The task node inside PROJECT, with a deadline and a grade. */
export const TASK = "22";

/** The single page shown in an iframe by node PAGE. */
export const PAGE_SRC = "/m/0a1b2c3d/page.html";
export const SUBFOLDER = "Slides";
/** Folder forms by action: their CSRF token and the download link each row hands out. */
export const DOWNLOADS: Record<string, [string, Record<string, string>]> = {
  "/auth/1:2:4:ofo_200:fid/": ["csrf-folder", { "1": "/m/dl-sheet1/" }],
  "/auth/1:2:4:ofo_210:fid/": ["csrf-subfolder", { "0": "/m/dl-intro/" }],
};
export const SHEET = pdf([["Exercise sheet 1"], ["Task 2: sort the list"]]);
export const INTRO = pdf([["Introduction slides"]]);
export const VOCAB = xlsx([
  ["casa", "house"],
  ["gatto", "cat"],
  ["Unità", "1"],
]);
/** The document node's Download button; answers with /m/dl-vocab/. */
export const DOCUMENT_EVENT = "/auth/1:2:6:doc:1/";
export const FILES: Record<string, Uint8Array> = {
  "/m/dl-sheet1/": SHEET,
  "/m/dl-intro/": INTRO,
  "/m/dl-vocab/": VOCAB,
};
export const FILE_NAMES: Record<string, string> = { "/m/dl-vocab/": "Liste%20vocabolario.xlsx" };
export const THREAD_URL = `${BASE}/auth/RepositoryEntry/${COURSE}/CourseNode/${FORUM}/Message/`;
