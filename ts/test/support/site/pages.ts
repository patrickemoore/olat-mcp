/** HTML the fake site serves for business paths, built from the synthetic fixtures. */
import { coursePage, fixture, LEAF } from "../../client/helpers.ts";
import {
  COURSE,
  DOCUMENT,
  DOCUMENT_EVENT,
  FOLDER,
  FORUM,
  HOME_ID,
  OTHER_COURSE,
  PAGE,
  PAGE_SRC,
  PROJECT,
  PROJECT_CHILDREN,
  SUBFOLDER,
  TASK,
} from "./data.ts";

const NODE = /^\/auth\/RepositoryEntry\/(\d+)(?:\/CourseNode\/(\d+))?(?:\/path=~~([^/]+)\/0)?$/;
const NO_MENU = "<html><head><title>Not found</title></head><body class='o_body'></body></html>";
const OTHER_MENU =
  "<html><head><title>Example Studies</title></head><body class='o_body'>" +
  `<div class="o_tree"><ul>${LEAF("30", "o_CourseModule_icon", "Introduction to Example Studies")}` +
  '</ul></div><div id="o_main_center_content_inner"><p>Nothing yet.</p></div></body></html>';
const STATIC: Record<string, string> = {
  "/auth/MyCoursesSite/0": "courses.html",
  [`/auth/HomeSite/${HOME_ID}/notifications/0`]: "notifications.html",
};

export const e2eFixture = (name: string): string => fixture(`e2e/${name}`);

/** The page at the (unquoted) business ``path``, or null if the site has no such page. */
export function page(path: string): string | null {
  const name = STATIC[path];
  if (name !== undefined) {
    return fixture(name);
  }
  const match = NODE.exec(path);
  if (match === null) {
    return null;
  }
  const [, course, node, sub] = match;
  if (course === COURSE) {
    return nodePage(node ?? "", sub);
  }
  return course === OTHER_COURSE && !node ? OTHER_MENU : NO_MENU;
}

function contents(node: string): string | undefined {
  const download =
    `<div class='o_cnd_run'><a href='javascript:;' onclick="o_XHREvent('${DOCUMENT_EVENT}'` +
    ",true,true,'cid','run.download','_csrf','csrf-doc'); return false;\">Download</a></div>";
  const pages: Record<string, string> = {
    [PAGE]: `<p>Intro</p><iframe src='${PAGE_SRC}'></iframe>`,
    [PROJECT]: "<p>Everything about the project.</p>",
    [FOLDER]: fixture("folder.html"),
    [FORUM]: e2eFixture("forum.html"),
    [TASK]: fixture("task.html"),
    [DOCUMENT]: download,
  };
  return pages[node];
}

function nodePage(node: string, sub: string | undefined): string | null {
  if (sub !== undefined) {
    return sub === SUBFOLDER ? coursePage(e2eFixture("subfolder.html")) : null;
  }
  const content = contents(node) ?? "<p>Welcome to the example course.</p>";
  return coursePage(content, node === PROJECT || PROJECT_CHILDREN.includes(node));
}
