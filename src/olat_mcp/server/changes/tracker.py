"""Remembers when each item was first seen and picks out what is new since a time."""

from __future__ import annotations

import hashlib
from datetime import datetime
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from olat_mcp.server.changes.scan import Item
    from olat_mcp.storage.seen import SeenStore

TRACKING_SINCE = "tracking_since"


def digest(key: str) -> str:
    """A short hash of an item key, so names of files never reach the store."""
    return hashlib.sha256(key.encode()).hexdigest()[:16]


def record(store: SeenStore, items: list[Item], now: datetime, *, prune: bool) -> dict[str, str]:
    """Add first-seen dates for new items; with ``prune`` forget items that are gone."""
    seen = store.load()
    current = {digest(i.key) for i in items if i.key}
    stamp = now.isoformat(timespec="seconds")
    updated = {
        **dict.fromkeys(current, stamp),
        **seen,
        TRACKING_SINCE: seen.get(TRACKING_SINCE, stamp),
    }
    if prune:
        updated = {k: v for k, v in updated.items() if k in current or k == TRACKING_SINCE}
    if updated != seen:
        store.save(updated)
    return updated


def changed_at(item: Item, seen: dict[str, str]) -> datetime | None:
    """When ``item`` changed: OLAT's own date, else when it was first seen after tracking began."""
    if item.modified is not None:
        return item.modified
    first = seen.get(digest(item.key)) if item.key else None
    if first is None or first == seen[TRACKING_SINCE]:
        return None  # already there when tracking began: no way to know
    return datetime.fromisoformat(first)
