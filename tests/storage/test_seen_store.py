from __future__ import annotations

from typing import TYPE_CHECKING

from firestore_fakes import FakeClient

from olat_mcp.storage.firestore_seen import FirestoreSeenStore
from olat_mcp.storage.seen import FileSeenStore, MemorySeenStore

if TYPE_CHECKING:
    from pathlib import Path

SEEN = {"tracking_since": "2026-12-01T00:00:00+00:00", "ab12": "2026-12-02T00:00:00+00:00"}


def test_memory_store() -> None:
    store = MemorySeenStore()
    assert store.load() == {}
    store.save(SEEN)
    assert store.load() == SEEN


def test_file_store_round_trip(tmp_path: Path) -> None:
    store = FileSeenStore(tmp_path / "dir" / "seen.json")
    assert store.load() == {}
    store.save(SEEN)
    assert store.load() == SEEN


def test_file_store_ignores_bad_files(tmp_path: Path) -> None:
    path = tmp_path / "seen.json"
    path.write_text("not json", encoding="utf-8")
    assert FileSeenStore(path).load() == {}
    path.write_text("[1, 2]", encoding="utf-8")
    assert FileSeenStore(path).load() == {}


def test_file_store_default_path() -> None:
    assert str(FileSeenStore()._path).endswith("seen.json")  # noqa: SLF001


def test_firestore_store() -> None:
    client = FakeClient()
    store = FirestoreSeenStore(client)  # type: ignore[arg-type]
    assert store.load() == {}
    store.save(SEEN)
    assert store.load() == SEEN
    assert client.path == ["olat-mcp", "seen"]
