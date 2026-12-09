"""``olat-mcp serve``: run the MCP server."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import argparse


def add_parser(commands: argparse._SubParsersAction[argparse.ArgumentParser]) -> None:
    """Add the ``serve`` subcommand."""
    parser = commands.add_parser("serve", help="run the MCP server (stdio by default)")
    parser.add_argument("--http", action="store_true", help="serve HTTP on $PORT (Cloud Run)")
    parser.set_defaults(run=run)


def run(args: argparse.Namespace) -> None:
    """Serve over stdio on this computer, or over streamable HTTP on Cloud Run."""
    if args.http:
        from olat_mcp.server import hosted  # noqa: PLC0415 - needs the cloud extra

        hosted.run()
        return
    from olat_mcp.server.app import build_server  # noqa: PLC0415
    from olat_mcp.server.session import OlatSession  # noqa: PLC0415
    from olat_mcp.storage.keychain import KeychainSessionStore  # noqa: PLC0415 - keeps --version fast

    downloads = Path.home() / "Downloads" / "OLAT"
    build_server(OlatSession(KeychainSessionStore), download_dir=downloads).run(show_banner=False)
