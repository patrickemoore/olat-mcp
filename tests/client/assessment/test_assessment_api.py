from helpers import Mocked, course_page, fixture


async def test_assessment_reads_steps_and_result(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/22").respond(
        text=course_page(fixture("task.html"))
    )
    found = await client.assessment("1001", "22")
    assert [s.title for s in found.steps][:2] == ["Task assignment", "Task submission"]
    assert found.result is not None
    assert found.result.fields["Success status"] == "Passed"


async def test_node_without_task(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/11").respond(text=course_page("<p>Hi</p>"))
    found = await client.assessment("1001", "11")
    assert (found.steps, found.result) == ([], None)
