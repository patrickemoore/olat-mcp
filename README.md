# OLAT MCP

![OLAT MCP: the setup page next to the tagline "Your UZH courses, open to your AI assistant"](docs/hero.png)

[![CI](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml)
[![Coverage gate](https://img.shields.io/badge/coverage%20gate-90%25-brightgreen)](.github/workflows/ci.yml)
[![Licence](https://img.shields.io/github/license/patrickemoore/olat-mcp)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server for OLAT, the learning platform of the
University of Zurich ([lms.uzh.ch](https://lms.uzh.ch)). It lets Claude, ChatGPT or another
MCP client read your courses, folders, pages and forums and tell you what's new.

<!-- mcp-name: io.github.patrickemoore/olat-mcp -->

![Architecture: MCP clients talk to your own OLAT MCP, which reads lms.uzh.ch](docs/architecture.svg)

## What it does

Every student runs their own copy with their own OLAT session, by default on Vercel's free
Hobby plan with a free Upstash Redis database. There is no shared server, and I host nothing
but the setup page. All tools only read.

| Tool | What it returns | Read-only |
| --- | --- | --- |
| `list_courses` | Your courses, with their keys | Yes |
| `course_tree` | A course's menu: each node's id, title and type | Yes |
| `read_node` | A course page, info or news node as Markdown | Yes |
| `list_folder` | The files and subfolders of a folder node | Yes |
| `read_file` | The text of a PDF, slide deck, Word or Excel file, notebook or text file, in parts if long | Yes |
| `forum_threads` | A forum's threads, newest activity first | Yes |
| `read_thread` | The posts of one forum thread | Yes |
| `whats_new` | Recent files, posts and news from the courses you subscribe to | Yes |
| `changes` | New or updated threads, files and pages since a time | Yes |
| `deadlines` | Task and test deadlines, soonest first, with your status | Yes |
| `grades` | Results and feedback for tasks, tests and assessments | Yes |
| `session_status` | Whether your OLAT session still works | Yes |
| `search` | Pages, files and threads matching some words | Yes |
| `fetch` | One search result in full (used by ChatGPT's deep research) | Yes |

Courses can be named by key or by part of the title ("ATAI"). Every result links back to the
OLAT page. OLAT's REST API is closed to students, so OLAT MCP reads the normal web pages with
your session cookie, like a browser would, one request at a time.

## Setup

About five minutes, no terminal, no card. You need a UZH edu-ID, a free
[GitHub](https://github.com/signup) account and a free [Vercel](https://vercel.com/signup)
account.

1. Open the [setup page](https://patrickemoore.github.io/olat-mcp/) and add its browser
   extension (Chrome, Edge or Firefox).
2. Click **Deploy to Vercel**, connect GitHub when asked, deploy, then add the free Upstash
   Redis database under Storage and redeploy.
3. Paste your project's address (`https://<project>.vercel.app`) into the page. It shows your
   owner code, the key to your server; save it in your password manager.
4. Click **Add to Claude**, then Add and Connect. For ChatGPT, see [docs/chatgpt.md](docs/chatgpt.md).

From then on, signing in to lms.uzh.ch as usual is all you do: the extension hands the new
session to your server. How it works: [docs/no-terminal.md](docs/no-terminal.md).

Cloudflare Workers (paid plan, opt-in), Google Cloud Run (`uvx olat-mcp setup`) and running on
your own computer are described in [docs/development.md](docs/development.md) and
[docs/cost.md](docs/cost.md).

### Check that it works

Ask Claude "list my OLAT courses". You should see your courses, each with a link. If it says
the session has ended, sign in to lms.uzh.ch again. OLAT allows one sign-in at a time, so
signing in on another device ends the server's session; with the extension, signing in in
that browser reconnects it. On a phone use Firefox (Android) or Orion (iPhone)
([details](docs/no-terminal.md#phones)).

## Security

- Your edu-ID password and MFA codes are typed only into the edu-ID page. The extension sends
  only the lms.uzh.ch session cookie.
- Each session is stored encrypted in the student's own project. Only someone with your owner
  code can use it. Course files and pages are not stored, and nothing is written to OLAT.
- Running your own copy is my reading of UZH's IT rules and the edu-ID terms, not UZH's.

More: [security](docs/security.md), [cost](docs/cost.md), [design](docs/design.md),
[alternatives](docs/alternatives.md), [development](docs/development.md).

Limits: the session ends when OLAT ends it; long PDFs are read a few pages per call; it can't
be in Claude's connector directory because OLAT belongs to UZH; an OLAT update can break a
tool until it is fixed here.

## Disclaimer

OLAT MCP is an unofficial personal project, not affiliated with or endorsed by UZH or
frentix/OpenOlat. It is provided as is, without warranty, and you are responsible for
following UZH's rules. The biggest risk is that automated use could get your OLAT account
limited or closed. Details: [docs/disclaimer.md](docs/disclaimer.md).

## Licence

Apache License 2.0, see [LICENSE](LICENSE).
