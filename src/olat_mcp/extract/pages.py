"""Split long text into parts small enough for one tool result."""

from __future__ import annotations

PART_CHARS = 20_000  # about 5,000 tokens: a long lecture is read in a few calls


def paginate(sections: list[str], size: int = PART_CHARS) -> list[str]:
    """Join ``sections`` into parts of at most ``size`` characters, splitting huge ones."""
    parts: list[str] = []
    current = ""
    for piece in (p for s in sections for p in _cut(s, size)):
        if current and len(current) + 2 + len(piece) > size:
            parts.append(current)
            current = ""
        current = f"{current}\n\n{piece}" if current else piece
    return [*parts, current] if current else parts


def _cut(section: str, size: int) -> list[str]:
    return [section[i : i + size] for i in range(0, len(section), size)] or [section]
