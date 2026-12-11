# olat-mcp

[![CI](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server for OLAT, the learning platform of the
University of Zurich ([lms.uzh.ch](https://lms.uzh.ch)). It lets Claude, ChatGPT or another
MCP client read your courses, folders, pages and forums and tell you what's new.

Every student runs their own copy with their own OLAT session, by default as a free
Cloudflare Worker in their own account. There is no shared server, and I host nothing but
the setup page.

<!-- mcp-name: io.github.patrickemoore/olat-mcp -->

Read-only. Early development. A personal project, not affiliated with UZH or frentix.

![Architecture: MCP clients talk to your own olat-mcp, which reads lms.uzh.ch](docs/architecture.svg)

## What it does

| Tool | What it returns |
| --- | --- |
| `list_courses` | Your courses, with their keys |
| `course_tree` | A course's menu: each node's id, title and type |
| `read_node` | A course page, info or news node as Markdown |
| `list_folder` | The files and subfolders of a folder node |
| `read_file` | The text of a PDF, slide deck, Word or Excel file, notebook or text file, in parts if long |
| `download_file` | Saves a file to your Downloads folder (only when it runs on your computer) |
| `forum_threads` | A forum's threads, newest activity first |
| `read_thread` | The posts of one forum thread |
| `whats_new` | Recent files, posts and news from the courses you subscribe to |
| `changes` | New or updated threads, files and pages since a time |
| `deadlines` | Task and test deadlines, soonest first, with your status |
| `grades` | Results and feedback for tasks, tests and assessments |
| `session_status` | Whether your OLAT session still works |
| `search`, `fetch` | Find pages, files and threads by words, and read one in full (used by ChatGPT's deep research) |

Courses can be named by key or by part of the title ("ATAI"). Every result links back to the
OLAT page. OLAT's REST API is closed to students, so olat-mcp reads the normal web pages with
your session cookie, like a browser would, one request at a time.

## Setup

About five minutes and five clicks, no terminal, no card. You need a UZH edu-ID, a free
[GitHub](https://github.com/signup) account and a free [Cloudflare](https://dash.cloudflare.com/sign-up)
account.

1. Open the [setup page](https://patrickemoore.github.io/olat-mcp/) and add its browser
   extension (Chrome, Edge or Firefox).
2. Click **Deploy to Cloudflare**, connect GitHub when asked, and click **Create and deploy**.
3. Paste your Worker's address (`https://olat-mcp.<you>.workers.dev`) into the page. It shows
   your owner code, the key to your Worker; save it in your password manager.
4. Click **Add to Claude**, then Add and Connect. For ChatGPT, see [docs/chatgpt.md](docs/chatgpt.md).

From then on, signing in to lms.uzh.ch as usual is all you do: the extension hands the new
session to your Worker. How it works: [docs/no-terminal.md](docs/no-terminal.md).

### Advanced: Google Cloud or your own computer

If you are comfortable with a terminal: `uvx olat-mcp setup` in
[Cloud Shell](https://shell.cloud.google.com/?show=terminal) deploys the same server to
Cloud Run in your own Google Cloud project (Google asks for a card; a USD 5 cap switches it
off). To run it locally for Claude Desktop instead, `uv tool install "olat-mcp[login]"`,
`olat-mcp login`, and add `{"command": "olat-mcp", "args": ["serve"]}` under `mcpServers`.
Details: [docs/development.md](docs/development.md).

### Check that it works

Ask Claude "list my OLAT courses". You should see the courses from your OLAT start page, each
with a link. If it says the session has ended, sign in to lms.uzh.ch again. OLAT allows one
sign-in at a time, so signing in on another device ends the server's session; with the
browser extension, signing in in that browser reconnects it by itself. On a phone, sign in to
OLAT in Firefox (Android) or Orion (iPhone) with the extension; Chrome and Safari on phones
cannot run it ([docs/no-terminal.md](docs/no-terminal.md#phones)).

## Security

- Your edu-ID password and MFA codes are typed only into the edu-ID page. The extension sends
  only the lms.uzh.ch session cookie, never edu-ID's.
- I host nothing; each student's Worker holds their own session, encrypted with a key
  generated inside their Worker. Only someone with your owner code can use it.
- Course files and pages are not stored. Nothing is written to OLAT, and requests are paced.
- Running your own copy keeps you within UZH's IT rules and the edu-ID terms, which forbid
  handing your login to someone else. This is my reading of them, not UZH's.

## Limits

- The session ends when OLAT or edu-ID ends it; then sign in to lms.uzh.ch again.
- On Cloudflare's free plan, long PDFs are read a few pages per call.
- It is not in Claude's connector directory, and can't be: the directory requires servers to
  call only endpoints their author controls, and OLAT belongs to UZH. You add it by link.
- It reads HTML pages, so an OLAT update can break a tool until it is fixed here.

More: [security](docs/security.md), [cost](docs/cost.md), [design](docs/design.md),
[alternatives](docs/alternatives.md), [development](docs/development.md).

## Disclaimer and license

Unofficial; not affiliated with or endorsed by UZH or frentix/OpenOlat. Provided as is, with no
warranty, and not legal advice ([docs/disclaimer.md](docs/disclaimer.md)). Apache License 2.0,
see [LICENSE](LICENSE).
