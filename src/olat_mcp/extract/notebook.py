"""Jupyter notebooks: the Markdown and code cells, without their outputs."""

from __future__ import annotations

import json


def cells(data: bytes) -> list[str]:
    """Each cell of an .ipynb file: Markdown as is, code in a fenced block.

    Raises:
        ValueError: If the file is not a notebook.
    """
    try:
        notebook = json.loads(data)
        language = notebook.get("metadata", {}).get("kernelspec", {}).get("language", "")
        return [_cell(cell, language) for cell in notebook["cells"]]
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        msg = "not a readable Jupyter notebook"
        raise ValueError(msg) from exc


def _cell(cell: dict[str, object], language: str) -> str:
    source = cell["source"]
    text = "".join(source) if isinstance(source, list) else str(source)
    if cell["cell_type"] == "code" and text.strip():
        return f"```{language}\n{text.strip()}\n```"
    return text
