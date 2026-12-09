"""A small in-memory cache with an age limit, so repeated tool calls don't reload OLAT.

Nothing here is written to disk, and everything is gone when the process stops.
"""

from __future__ import annotations

import time
from collections import OrderedDict
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable


class TtlCache[K, V]:
    """Up to ``size`` values, each forgotten once it is ``ttl`` seconds old."""

    def __init__(
        self, ttl: float, size: int = 64, clock: Callable[[], float] = time.monotonic
    ) -> None:
        """Keep values for ``ttl`` seconds as measured by ``clock``."""
        self._ttl, self._size, self._clock = ttl, size, clock
        self._items: OrderedDict[K, tuple[float, V]] = OrderedDict()

    def get(self, key: K) -> V | None:
        """The value for ``key`` if it is fresh enough, else None."""
        item = self._items.get(key)
        if item is None or self._clock() - item[0] >= self._ttl:
            self._items.pop(key, None)
            return None
        self._items.move_to_end(key)
        return item[1]

    def put(self, key: K, value: V) -> V:
        """Store ``value``, dropping the least recently used value when full."""
        self._items[key] = (self._clock(), value)
        self._items.move_to_end(key)
        while len(self._items) > self._size:
            self._items.popitem(last=False)
        return value
