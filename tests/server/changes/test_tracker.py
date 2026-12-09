from datetime import UTC, datetime

from olat_mcp.server.changes.scan import Item
from olat_mcp.server.changes.tracker import TRACKING_SINCE, changed_at, digest, record
from olat_mcp.storage.seen import MemorySeenStore

DAY1, DAY2 = datetime(2026, 12, 1, tzinfo=UTC), datetime(2026, 12, 2, tzinfo=UTC)
OLD = Item("file", "a.pdf", "C", "u", "1/2/a.pdf/1 MB")
NEW = Item("file", "b.pdf", "C", "u", "1/2/b.pdf/2 MB")
THREAD = Item("forum thread", "Exam", "C", "u", "", DAY1)


def test_first_scan_sets_the_baseline() -> None:
    store = MemorySeenStore()
    seen = record(store, [OLD, THREAD], DAY1, prune=True)
    assert seen == {digest(OLD.key): DAY1.isoformat(), TRACKING_SINCE: DAY1.isoformat()}
    assert store.load() == seen
    assert changed_at(OLD, seen) is None
    assert changed_at(THREAD, seen) == DAY1


def test_later_items_get_their_first_seen_date() -> None:
    store = MemorySeenStore()
    record(store, [OLD], DAY1, prune=True)
    seen = record(store, [OLD, NEW], DAY2, prune=False)
    assert changed_at(NEW, seen) == DAY2
    assert changed_at(OLD, seen) is None
    assert changed_at(Item("page", "x", "C", "u", "never-seen"), seen) is None


def test_prune_forgets_items_that_are_gone() -> None:
    store = MemorySeenStore()
    record(store, [OLD, NEW], DAY1, prune=True)
    assert record(store, [NEW], DAY2, prune=False).keys() == {
        digest(OLD.key),
        digest(NEW.key),
        TRACKING_SINCE,
    }
    assert record(store, [NEW], DAY2, prune=True).keys() == {digest(NEW.key), TRACKING_SINCE}


def test_digest_hides_names() -> None:
    assert "a.pdf" not in digest(OLD.key)
    assert len(digest(OLD.key)) == 16
