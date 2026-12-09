"""Command-line entry point."""

from __future__ import annotations

import argparse

from olat_mcp import __version__
from olat_mcp.cli import serve


def main(argv: list[str] | None = None) -> int:
    """Run the command line interface.

    Args:
        argv: Arguments without the program name. Defaults to ``sys.argv[1:]``.

    Returns:
        The process exit code.
    """
    parser = argparse.ArgumentParser(prog="olat-mcp", description="MCP server for UZH OLAT.")
    parser.add_argument("-V", "--version", action="version", version=f"olat-mcp {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)
    serve.add_parser(commands)
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        return int(exc.code or 0)
    args.run(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
