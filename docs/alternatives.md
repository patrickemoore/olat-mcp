# Alternatives and why this exists

Checked in December 2026.

## Is there an official OLAT MCP?

No. frentix, who make OpenOlat, have not shipped an MCP server. OpenOlat 21.0 (July 2026) and
21.1 (October 2026) add AI features inside OpenOlat (AI grading of free-text answers, image
descriptions, the Sophia help chat) and a reworked REST API, but nothing that lets Claude or
ChatGPT read a student's courses.

UZH runs its own build, branded OLAT, that follows OpenOlat about half a year behind. OLAT
8.0 (March 2026) is based on OpenOlat 20.0/20.1, and 8.2 and 8.3 (June and July 2026) on
20.3.x. If that pattern holds, OpenOlat 21 reaches lms.uzh.ch around the spring 2027
semester break. That is a guess from the release notes, not something UZH has announced.

Even if a future OpenOlat ships an MCP server, it would very likely sit on the REST API and
need UZH to switch it on for students. Today UZH blocks the REST API for students, on campus
and off, and WebDAV only works on the UZH network or VPN.

## Other community servers

[OpenOlat-MCP-API](https://github.com/vctrchappot/OpenOlat-MCP-API) is a read-only MCP
server for another OpenOlat school (olat.bms-w.ch). It is broader in some ways (calendar,
groups, WebDAV) but signs in with an OpenOlat username and password through the REST API,
WebDAV and the login form. None of those work at UZH: there is no OLAT password behind
edu-ID, and REST and WebDAV are closed to students.

## What olat-mcp does differently

- Signs in through edu-ID in your own browser and keeps only the lms.uzh.ch session cookie.
  It never sees your password or MFA codes.
- Uses only the normal web pages, so it works off campus without VPN or REST access.
- Built for students: deadlines and your status, grades and feedback, what changed since a
  time, and search across your courses, not just raw course trees.
- Works with ChatGPT as well as Claude, including ChatGPT's deep research (`search` and
  `fetch`).
- Runs on your computer or as your own service on Google Cloud for free, so it works from
  your phone. There is no shared server holding other people's sessions.

## What it does not do

- It is tied to lms.uzh.ch. Other OpenOlat sites may work, but are not tested.
- It cannot sign you in again by itself. When OLAT ends the session you run
  `olat-mcp login` again.
- It is read-only. It does not hand in work or post in forums.

If UZH ever opens an official API or MCP server for students, use that instead.
