# Alternatives and why this exists

Checked in December 2026.

## OpenOlat's own MCP server

OpenOlat is getting a built-in MCP server (package `org.olat.mcp`). It is on the main branch
for **OpenOlat 21.2**, which is not released yet, and it is not in 21.1. It is off by
default (`mcp.enabled=false`) and an administrator has to switch it on and enable a profile.

How it works: each user creates a personal token (`oomcp_...`) in their settings, and the
client sends it as `Authorization: Bearer` to `https://<instance>/mcp`. Tools run inside
OpenOlat with the user's own rights. The default "Learner" profile would give students five
read tools:

| Tool | What it returns |
| --- | --- |
| `openolat_whoami` | The account, its roles and granted tools |
| `course_query` | Your courses, or one course's description, objectives, progress and score |
| `lecture_query` | Your lecture events in a date window |
| `todo_query` | Your to-dos |
| `news_query` | News from your subscriptions since a date (up to 30 days back) |

The other 14 tools are for projects (notes, files, milestones and so on) and to-do changes,
meant for authors and pilots.

## Where olat-mcp still fits

**It works at UZH now.** UZH runs its own build, branded OLAT, about half a year behind
OpenOlat: OLAT 8.0 (March 2026) is based on OpenOlat 20.0/20.1, and 8.2 and 8.3 (June and
July 2026) on 20.3.x. At that pace 21.2 would reach lms.uzh.ch around late 2027, and then
UZH still has to switch the MCP server on for students. They keep the REST API closed to
students today. Those dates are a guess from the release notes, not anything UZH has said.

**It reads what is inside a course.** The built-in tools list your courses but do not open
them. olat-mcp reads the course menu, pages, folders and files (PDF, slides, Word, Excel,
notebooks), forums, task deadlines and your status, grades and feedback, and searches
across all of it. That is most of what a student asks about.

**It works from Claude on the web and phone, and from ChatGPT.** The built-in server only
takes a pasted bearer token, which suits Claude Code or VS Code. Claude's and ChatGPT's
connectors sign in with OAuth, which olat-mcp provides. It also has the `search` and `fetch`
tools ChatGPT's deep research needs.

**It does not depend on your university.** You run your own copy with your own session, by
default on Vercel's free plan in your own account, set up with a few clicks.

## What it does not do

- It is tied to lms.uzh.ch. Other OpenOlat sites may work but are not tested.
- It cannot sign you in again by itself. When OLAT or edu-ID ends the session you sign in
  to lms.uzh.ch again, and the browser extension hands the new session to your copy (or
  you run `olat-mcp login`). A built-in token would last up to a year.
- It is not in Claude's or ChatGPT's connector directory, and can't be: Claude's directory
  requires servers to call only endpoints their author controls, and ChatGPT does not list
  unofficial third-party connectors. You add your own copy as a custom connector.
- It reads HTML pages, so an OLAT update can break a tool until it is fixed here. The
  built-in server has a stable tool contract.
- It is read-only. It does not hand in work or post in forums.

Once UZH switches on OpenOlat's MCP server for students, use it for what it covers. olat-mcp
stays useful for course content until the built-in server reads it too.

## Where to host your copy

The default is your own Vercel Hobby project with an Upstash Redis store, both on free plans: no card, no terminal, and I host
nothing. Your own Google Cloud project (Cloud Run, a card for billing, a terminal command) and
your own computer (Claude Desktop only) remain as advanced options. Why not a shared server,
a router, a confidential-computing enclave, Apps Script, Deno Deploy, Val Town or Hugging Face:
see [design decisions](design.md#decisions).

## Other community servers

[OpenOlat-MCP-API](https://github.com/vctrchappot/OpenOlat-MCP-API) is a read-only server
for another school (olat.bms-w.ch). It signs in with an OpenOlat username and password
through the REST API, WebDAV and the login form, none of which work for UZH students:
edu-ID has no OLAT password, and REST and WebDAV are closed to students.
