"""The README's tool table lists exactly the tools the TypeScript server registers."""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).parents[1]
README = ROOT / "README.md"
TS_TOOLS = ROOT / "ts" / "src" / "server" / "tools"


def readme_tools() -> set[str]:
    section = README.read_text(encoding="utf-8").split("## What it does")[1].split("\n## ")[0]
    rows = [line for line in section.splitlines() if line.startswith("| `")]
    return {name for row in rows for name in re.findall(r"`(\w+)`", row.split("|")[1])}


def registered_tools() -> set[str]:
    """Tool names from the `name: "..."` of each `defineTool` in ts/src/server/tools."""
    return {
        name
        for path in TS_TOOLS.glob("*.ts")
        for name in re.findall(r'^\s+name: "(\w+)",$', path.read_text("utf-8"), re.MULTILINE)
    }


def test_readme_lists_every_registered_tool() -> None:
    assert readme_tools() == registered_tools()


def test_every_listed_tool_is_marked_read_only() -> None:
    section = README.read_text(encoding="utf-8").split("## What it does")[1].split("\n## ")[0]
    rows = [line for line in section.splitlines() if line.startswith("| `")]
    assert rows
    assert all(row.rstrip().endswith("| Yes |") for row in rows)
