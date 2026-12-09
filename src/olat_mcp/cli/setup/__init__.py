"""``olat-mcp setup``: from a Google account to a running instance in one command.

Every step is idempotent, so running setup again updates the instance and shows the
details again.
"""

from __future__ import annotations

import time
from typing import TYPE_CHECKING

from olat_mcp.cli.setup import billing, deploy, finish, gcloud, image, infra, state, tofu
from olat_mcp.cli.setup.runner import SubprocessRunner, say

if TYPE_CHECKING:
    import argparse

    from olat_mcp.cli.setup.runner import Runner


def add_arguments(parser: argparse.ArgumentParser) -> None:
    """Add the ``setup`` options to ``parser``."""
    parser.add_argument("--project", help="Google Cloud project ID (default: remembered or new)")
    parser.add_argument("--region", help="region for the instance (default: europe-west6)")
    parser.add_argument("--infra", help="local infra folder (default: download from GitHub)")


def setup(args: argparse.Namespace, runner: Runner | None = None) -> int:
    """Deploy or update the instance and print how to finish; return the exit code."""
    start = time.monotonic()
    runner = runner or SubprocessRunner()
    gcloud.ensure_account(runner)
    saved = state.load()
    project = args.project or saved.get("project") or gcloud.new_project_id()
    gcloud.ensure_project(runner, project)
    state.save({**saved, "project": project})
    account = billing.ensure_billing(runner, project)
    gcloud.enable_apis(runner, project)
    bucket = gcloud.ensure_bucket(runner, project)
    binary = tofu.find(runner, state.cache_dir())
    folder = infra.prepare(args.infra, state.cache_dir(), bucket)
    target = deploy.Target(project, account, args.region, newest_image())
    finish.show(deploy.deploy(runner, binary, folder, target), time.monotonic() - start)
    return 0


def newest_image() -> str:
    """This release's image by digest, or by tag when ghcr.io cannot be reached."""
    try:
        return image.latest()
    except (OSError, KeyError, ValueError):
        say("Could not look up the image digest on ghcr.io; deploying the release tag.")
        return image.tagged()
