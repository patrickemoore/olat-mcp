"""Command-line entry point."""

from __future__ import annotations

import argparse
import sys

from olat_mcp import __version__
from olat_mcp.cli import login, serve


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="olat-mcp", description=__doc__)
    parser.add_argument("-V", "--version", action="version", version=f"olat-mcp {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)
    project_help = (
        "your Google Cloud project; the session is stored encrypted in its Firestore "
        "instead of this computer's keychain"
    )
    sign_in = commands.add_parser("login", help="sign in to OLAT with edu-ID in a browser")
    sign_in.add_argument("--project", help=project_help)
    sign_in.add_argument(
        "--timeout", type=float, default=600, help="seconds to wait for sign-in (default 600)"
    )
    sign_out = commands.add_parser("logout", help="delete the stored OLAT session")
    sign_out.add_argument("--project", help=project_help)
    serve.add_parser(commands)
    return parser


def _run(args: argparse.Namespace) -> int:
    if args.command == "serve":
        return serve.run(args)
    if args.command == "login":
        return login.login(args.project, args.timeout)
    return login.logout(args.project)


def main(argv: list[str] | None = None) -> int:
    """Run the command line interface on ``argv`` (default ``sys.argv[1:]``); return the code."""
    try:
        args = _parser().parse_args(argv)
    except SystemExit as exc:  # --help, --version and usage errors
        return int(exc.code or 0)
    try:
        return _run(args)
    except Exception as exc:  # noqa: BLE001 - report any failure in one line
        sys.stderr.write(f"olat-mcp: {explain(exc)}\n")
    return 1


def explain(exc: Exception) -> str:
    """A one-line message for ``exc`` that says what to do about it."""
    if isinstance(exc, ModuleNotFoundError) and exc.name:
        extra = "login" if exc.name.startswith("playwright") else "cloud"
        return (
            f"this needs the '{extra}' extra. Reinstall with: uv tool install 'olat-mcp[{extra}]'"
        )
    if type(exc).__name__ == "DefaultCredentialsError":
        return "no Google credentials. Run `gcloud auth application-default login` first."
    return str(exc) or type(exc).__name__


if __name__ == "__main__":
    raise SystemExit(main())
