"""Fail if a Python or JavaScript file, or a Python function, is too long.

Files may have at most 100 physical lines. Functions and methods may have at most 20 lines
from the ``def`` line to their last line, not counting the docstring or blank lines. Biome
holds JavaScript and TypeScript functions to the same 20 lines (web/biome.json, ts/biome.json).
"""

import ast
import sys
from collections.abc import Iterator
from pathlib import Path

MAX_FILE_LINES = 100
MAX_FUNCTION_LINES = 20
ROOTS = ("src", "tests", "scripts")
JS_ROOTS = ("web/setup", "web/extension", "web/test", "ts/src", "ts/test")

Function = ast.FunctionDef | ast.AsyncFunctionDef


def _docstring_lines(func: Function) -> set[int]:
    first = func.body[0]
    if (
        isinstance(first, ast.Expr)
        and isinstance(first.value, ast.Constant)
        and isinstance(first.value.value, str)
    ):
        return set(range(first.lineno, (first.end_lineno or first.lineno) + 1))
    return set()


def _function_length(func: Function, lines: list[str]) -> int:
    span = range(func.lineno, (func.end_lineno or func.lineno) + 1)
    skip = _docstring_lines(func)
    return sum(1 for n in span if n not in skip and lines[n - 1].strip())


def check_length(path: Path) -> Iterator[str]:
    """Yield a message if the file is too long."""
    lines = path.read_text(encoding="utf-8").splitlines()
    if len(lines) > MAX_FILE_LINES:
        yield f"{path}: {len(lines)} lines (max {MAX_FILE_LINES})"


def check_file(path: Path) -> Iterator[str]:
    """Yield a message for each limit the file breaks."""
    source = path.read_text(encoding="utf-8")
    lines = source.splitlines()
    yield from check_length(path)
    for node in ast.walk(ast.parse(source, filename=str(path))):
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            length = _function_length(node, lines)
            if length > MAX_FUNCTION_LINES:
                yield (
                    f"{path}:{node.lineno}: {node.name} has {length} lines"
                    f" (max {MAX_FUNCTION_LINES})"
                )


def main() -> int:
    """Check every Python file under the source, test and script folders, and the JS files."""
    files = sorted(p for root in ROOTS for p in Path(root).rglob("*.py"))
    problems = [msg for path in files for msg in check_file(path)]
    scripts = sorted(
        p for root in JS_ROOTS for ext in ("*.js", "*.ts") for p in Path(root).rglob(ext)
    )
    problems += [msg for path in scripts for msg in check_length(path)]
    for msg in problems:
        sys.stdout.write(msg + "\n")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
