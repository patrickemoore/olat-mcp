"""Ranking for search: how many of the query's words a title contains, as whole words."""

from __future__ import annotations

import re

_WORD = re.compile(r"\w+")
# Words that would match almost every title, so they don't count towards a hit.
_STOP = frozenset({
    "a", "an", "and", "are", "at", "about", "by", "do", "does", "for", "from", "how", "i",
    "in", "is", "it", "my", "of", "on", "or", "the", "to", "was", "what", "when", "where",
    "which", "who", "why", "will", "with",
})  # fmt: skip


def words(text: str) -> set[str]:
    """The distinct words of ``text``, case-folded, without stop words."""
    return {w for w in _WORD.findall(text.casefold()) if w not in _STOP}


def score(query: set[str], text: str) -> int:
    """How many of the ``query`` words appear in ``text``."""
    return len(query & words(text))
