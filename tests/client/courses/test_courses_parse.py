from helpers import LEAF, course_page, fixture

from olat_mcp.client.courses.parse import parse_courses, parse_tree


def test_courses() -> None:
    courses = parse_courses(fixture("courses.html"))
    assert [(c.key, c.reference, c.semester) for c in courses] == [
        ("1001", "03VU00TEST01", "HS 2026"),
        ("1002", "03VU00TEST02", "HS 2026"),
    ]
    assert courses[0].title == "26HS Example Course on Algorithms (L+E)"


def test_collapsed_tree() -> None:
    nodes = parse_tree(course_page())
    assert [(n.id, n.type, n.depth, n.parent_id) for n in nodes] == [
        ("10", "course", 0, None),
        ("11", "page", 1, "10"),
        ("12", "structure", 1, "10"),
        ("13", "folder", 1, "10"),
        ("14", "forum", 1, "10"),
    ]
    assert [n.has_children for n in nodes] == [True, False, True, False, False]
    assert nodes[0].title == "26HS Example Course on Algorithms (L+E)"
    assert nodes[2].title == "Project"
    assert nodes[1].title == "Course Information"  # the label, not the description in title=


def test_expanded_tree() -> None:
    nodes = parse_tree(course_page(expanded=True))
    children = [(n.id, n.type, n.depth, n.parent_id) for n in nodes if n.parent_id == "12"]
    assert children == [("21", "page", 2, "12"), ("22", "task", 2, "12")]


def test_tree_entry_without_link() -> None:
    (node,) = parse_tree("<div class='o_tree'><ul><li data-nodeid='5'>x</li></ul></div>")
    assert (node.id, node.title, node.type) == ("5", "", "")


def test_document_node() -> None:
    leaf = LEAF.format(id="6", icon="o_filetype_file", title="Syllabus")
    (node,) = parse_tree(f"<div class='o_tree'><ul>{leaf}</ul></div>")
    assert (node.title, node.type) == ("Syllabus", "document")
