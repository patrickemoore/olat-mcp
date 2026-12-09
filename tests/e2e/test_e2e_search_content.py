"""search through page text, file names and forum threads, and fetch of files and threads."""

from fake_olat import COURSE, FOLDER, FORUM, PAGE, FakeOlat

from e2e.conftest import McpClient, call


async def test_search_finds_a_file_in_a_subfolder_and_fetch_reads_it(mcp: McpClient) -> None:
    hits = (await call(mcp, "search", query="intro slides"))["results"]
    assert hits[0]["id"] == f"{COURSE}/{FOLDER}/file/Slides/intro.pdf"
    assert hits[0]["title"].startswith("Slides/intro.pdf in ")
    doc = await call(mcp, "fetch", id=hits[0]["id"])
    assert doc["text"] == "## Page 1\n\nIntroduction slides"
    assert doc["metadata"]["kind"] == "file"


async def test_search_finds_page_text_and_forum_threads(mcp: McpClient) -> None:
    graphs = (await call(mcp, "search", query="graphs"))["results"]
    assert graphs[0]["id"] == f"{COURSE}/{PAGE}"
    exam = (await call(mcp, "search", query="exam dates"))["results"]
    assert exam[0]["id"] == f"{COURSE}/{FORUM}/thread/0"
    thread = await call(mcp, "fetch", id=exam[0]["id"])
    assert thread["metadata"] == {"course": COURSE, "node": FORUM, "kind": "thread", "thread": "0"}
    assert thread["text"].startswith("### ")


async def test_the_index_is_built_once(mcp: McpClient, site: FakeOlat) -> None:
    for query in ("graphs", "sheet", "exam"):
        await call(mcp, "search", query=query)
    folder_root = ("GET", f"/auth/RepositoryEntry/{COURSE}/CourseNode/{FOLDER}")
    assert site.requests.count(folder_root) == 1
