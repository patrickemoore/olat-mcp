// Checks that lms.uzh.ch still looks the way olat-mcp's parsers expect.
//
// Sign in to https://lms.uzh.ch, open the browser's developer console on any OLAT page,
// paste this file and press Enter. It makes the same read-only requests as the MCP tools
// (pages, and the allow-listed tab, select, download and taid events) on the first page,
// folder and forum found in your courses, and prints one PASS or FAIL line per check. It prints
// counts and CSS classes only, never course content, so the output is safe to share.
(async () => {
  const WINDOW = "4711"; // olat-mcp uses its own window id, as here
  const wait = () => new Promise((ok) => setTimeout(ok, 600)); // the client's rate limit
  const results = [];
  const check = (name, ok, detail = "") => results.push({ check: name, result: ok ? "PASS" : "FAIL", detail });
  const page = async (path) => {
    await wait();
    const html = await (await fetch(`${path}?oow=${WINDOW}`)).text();
    return new DOMParser().parseFromString(html, "text/html");
  };
  // Event answers come as JSON or wrapped in a tiny HTML page; olat-mcp reads both.
  const commands = (body) => {
    const at = body.trimStart().startsWith("{") ? body.indexOf("{") : body.search(/var r\s*=\s*\{/);
    const json = body.slice(body.indexOf("{", at));
    for (let end = json.lastIndexOf("}"); end > 0; end = json.lastIndexOf("}", end - 1)) {
      try { return JSON.parse(json.slice(0, end + 1)); } catch { /* shorter */ }
    }
    return null;
  };
  const args = (source, fn) => source.match(new RegExp(`${fn}\\(([^)]*)\\)`))[1]
    .split(",").map((a) => a.trim().replace(/^'|'$/g, ""));
  const post = async (action, data) => {
    await wait();
    const body = new URLSearchParams(data);
    const headers = { "X-Requested-With": "XMLHttpRequest" };
    return commands(await (await fetch(action, { method: "POST", body, headers })).text());
  };
  const formEvent = (doc, source) => {
    const a = args(source, "o_ffXHREvent");
    const form = doc.querySelector(`form#${a[0]}`);
    const data = { _csrf: form.querySelector("input[name=_csrf]").value, dispatchuri: a[2], dispatchevent: a[4] };
    for (let i = 9; i + 1 < a.length; i += 2) data[a[i]] = a[i + 1];
    return post(form.getAttribute("action"), data);
  };
  const redraw = (cmds) => new DOMParser().parseFromString(
    (cmds?.cmds || []).filter((c) => c.cmd === 2).flatMap((c) => c.cda.cps.map((p) => p.hfrag || "")).join(""), "text/html");
  const onclick = (el) => el?.getAttribute("onclick") || el?.getAttribute("href") || "";

  const list = await page("/auth/MyCoursesSite/0");
  const items = [...list.querySelectorAll(".o_repo_entry_list_item h3 a[href*='RepositoryEntry']")];
  check("course list", items.length > 0, `${items.length} courses`);
  const closed = list.documentElement.outerHTML.match(/o_ffXHREvent\([^)]*'tab','Closed'\)/);
  const finished = closed && await formEvent(list, closed[0]);
  check("finished courses tab", finished?.cmds, `${redraw(finished).querySelectorAll(".o_repo_entry_list_item").length} finished`);

  const types = {};
  for (const a of items) {
    const key = a.href.match(/RepositoryEntry\/(\d+)/)[1];
    const menu = [...(await page(`/auth/RepositoryEntry/${key}`)).querySelectorAll(".o_tree li[data-nodeid]")];
    for (const li of menu) {
      const type = (li.querySelector(".o_tree_link i.o_icon").className.match(/o_(\w+?)_icon/) || [])[1];
      types[type] ??= `/auth/RepositoryEntry/${key}/CourseNode/${li.dataset.nodeid}`;
    }
  }
  check("course menus", types.CourseModule, `node types: ${Object.keys(types).join(", ")}`);

  if (types.sp) {
    const frame = (await page(types.sp)).querySelector("#o_main_center_content_inner iframe[src^='/m/']");
    const type = frame && (await fetch(frame.getAttribute("src"))).headers.get("content-type");
    check("single page", type?.includes("html"), "iframe to /m/ served as HTML");
  }
  if (types.bc) {
    const folder = await page(types.bc);
    const table = folder.querySelector("table:has(tr.o_folder_row)");
    const heads = [...(table?.querySelectorAll("thead th") || [])].flatMap((th) => [...th.classList]);
    check("folder table", ["o_col_title", "o_col_size"].every((c) => heads.includes(c)), `${table?.querySelectorAll("tr.o_folder_row").length} rows`);
    const file = folder.querySelector("tr.o_folder_row[data-drag-file] a:has(i.o_icon_download)");
    const cmds = file && await formEvent(folder, onclick(file));
    const target = cmds?.cmds.find((c) => c.cmd === 5)?.cda.rurl;
    const reader = target && (await fetch(target)).body.getReader(); // first chunk only
    const size = reader && (await reader.read()).value?.length;
    reader?.cancel();
    check("folder download", size > 0, file ? "file bytes arrive" : "no file in this folder");
  }
  if (types.fo) {
    const forum = await page(types.fo);
    const link = forum.querySelector("table:has(th.o_col_thread) tbody tr td:nth-child(2) a");
    const posts = link && redraw(await formEvent(forum, onclick(link))).querySelectorAll(".o_forum_message .o_forum_message_body");
    check("forum thread", link && posts?.length > 0, link ? `${posts?.length} posts` : "no threads");
  }

  const home = list.documentElement.outerHTML.match(/\/auth\/HomeSite\/(\d+)/)[1];
  const subs = (await page(`/auth/HomeSite/${home}/notifications/0`)).documentElement.outerHTML;
  const tab = (subs.match(/o_XHREvent\([^)]*'taid','2'[^)]*\)/) || [""])[0];
  const a = tab && args(tab, "o_XHREvent");
  const csrf = (subs.match(/'_csrf','([^']+)'/) || [])[1] || "";
  const shown = a && redraw(await post(a[0], { taid: "2", _csrf: csrf })).body.innerHTML;
  const feed = shown?.match(/https:\/\/lms\.uzh\.ch\/rss\/personal\/[^"'\s<\\]+/);
  const rss = feed && await (await fetch(feed[0], { credentials: "omit" })).text();
  check("personal RSS feed", rss?.includes("<rss"), `${(rss?.match(/<item>/g) || []).length} items, works without cookies`);
  console.table(results);
})();
