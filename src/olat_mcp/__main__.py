"""Command-line entry point."""

import sys

from olat_mcp import __version__


def main(argv: list[str] | None = None) -> int:
    """Run the command line interface.

    Args:
        argv: Arguments without the program name. Defaults to ``sys.argv[1:]``.

    Returns:
        The process exit code.
    """
    args = sys.argv[1:] if argv is None else argv
    if args in (["--version"], ["-V"]):
        sys.stdout.write(f"olat-mcp {__version__}\n")
        return 0
    sys.stderr.write("usage: olat-mcp [--version]\n")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
