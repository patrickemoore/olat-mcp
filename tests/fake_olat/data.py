"""Ids, URLs and file contents of the fake student account. All of it is made up."""

from __future__ import annotations

import samples

BASE = "https://lms.uzh.ch"
HOME_ID = "4242"
USER, TOKEN = "ada-example", "test-token"
RSS_URL = f"{BASE}/rss/personal/{USER}/{TOKEN}/olat.rss"
ICAL_URL = f"{BASE}/ical/user/{USER}/{TOKEN}.ics"

# The session cookie the store starts with, and the one every page refreshes it to.
SESSION_COOKIE, FRESH_COOKIE = "test-session", "test-session-2"

COURSE, OTHER_COURSE, FINISHED_COURSE = "1001", "1002", "1003"
# Menu of COURSE: 10 root > 11 page, 12 structure (> 21, 22 collapsed), 13 folder, 14 forum.
ROOT, PAGE, PROJECT, FOLDER, FORUM = "10", "11", "12", "13", "14"
PROJECT_CHILDREN = ("21", "22")
DOCUMENT = "15"  # a document node (one file shown on its own), not in the menu
TASK = "22"  # the task node inside PROJECT, with a deadline and a grade

PAGE_SRC = "/m/0a1b2c3d/page.html"  # the single page shown in an iframe by node PAGE
SUBFOLDER = "Slides"
# Folder forms by action: their CSRF token and the download link each row hands out.
DOWNLOADS = {
    "/auth/1:2:4:ofo_200:fid/": ("csrf-folder", {"1": "/m/dl-sheet1/"}),
    "/auth/1:2:4:ofo_210:fid/": ("csrf-subfolder", {"0": "/m/dl-intro/"}),
}
SHEET = samples.pdf(["Exercise sheet 1", "Task 2: sort the list"])
INTRO = samples.pdf(["Introduction slides"])
VOCAB = samples.xlsx([["casa", "house"], ["gatto", "cat"], ["Unità", "1"]])
DOCUMENT_EVENT = "/auth/1:2:6:doc:1/"  # its Download button; answers with /m/dl-vocab/
FILES = {"/m/dl-sheet1/": SHEET, "/m/dl-intro/": INTRO, "/m/dl-vocab/": VOCAB}
FILE_NAMES = {"/m/dl-vocab/": "Liste%20vocabolario.xlsx"}
THREAD_URL = f"{BASE}/auth/RepositoryEntry/{COURSE}/CourseNode/{FORUM}/Message/"
