"""Google account, project, APIs and the OpenTofu state bucket, through gcloud."""

from __future__ import annotations

import json
import os
import secrets
import string
import tempfile
from typing import TYPE_CHECKING

from olat_mcp.cli.setup.runner import SetupError, say

if TYPE_CHECKING:
    from olat_mcp.cli.setup.runner import Runner

INSTALL = "https://cloud.google.com/sdk/docs/install"
# The google provider needs these before OpenTofu can enable the rest.
BOOTSTRAP_APIS = (
    "cloudresourcemanager.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
)
CLOUD_SHELL = "https://shell.cloud.google.com/?show=terminal"
NO_CLOUD_SHELL_CREDENTIALS = (
    "this Cloud Shell session has no Google credentials. Turn off ephemeral mode (More menu), "
    "click Authorize when Cloud Shell asks, and run setup again."
)
STATE_LOCATION = "us-central1"  # in Cloud Storage's always-free regions
# State holds the secrets in plain text, so old versions are not kept forever.
LIFECYCLE = {"rule": [{"action": {"type": "Delete"}, "condition": {"numNewerVersions": 5}}]}


def ensure_account(runner: Runner) -> None:
    """Make sure gcloud is installed and signed in."""
    if runner.which("gcloud") is None:
        msg = (
            f"gcloud not found. Run setup in Cloud Shell ({CLOUD_SHELL}), or install it: {INSTALL}"
        )
        raise SetupError(msg)
    get = ["gcloud", "auth", "list", "--filter=status:ACTIVE", "--format=value(account)"]
    account = runner.run(get)
    if not account:
        if os.environ.get("CLOUD_SHELL") == "true":
            # Cloud Shell signs gcloud in by itself, except in ephemeral sessions.
            raise SetupError(NO_CLOUD_SHELL_CREDENTIALS)
        runner.run(["gcloud", "auth", "login"], capture=False)
        account = runner.run(get)
    say(f"Google account: {account}")


def new_project_id() -> str:
    """A fresh project ID: ``olat-mcp-`` and six random letters or digits."""
    alphabet = string.ascii_lowercase + string.digits
    return "olat-mcp-" + "".join(secrets.choice(alphabet) for _ in range(6))


def ensure_project(runner: Runner, project: str) -> None:
    """Create ``project`` unless it exists."""
    try:
        runner.run(["gcloud", "projects", "describe", project, "--format=value(projectId)"])
    except SetupError:
        say(f"Creating project {project}...")
        runner.run(["gcloud", "projects", "create", project, "--name=olat-mcp"])
    else:
        say(f"Using project {project}")


def enable_apis(runner: Runner, project: str) -> None:
    """Enable the APIs OpenTofu needs to get started."""
    say("Enabling Google Cloud APIs...")
    runner.run(["gcloud", "services", "enable", *BOOTSTRAP_APIS, "--project", project])


def ensure_bucket(runner: Runner, project: str) -> str:
    """Create the versioned OpenTofu state bucket unless it exists; return its name."""
    bucket = f"{project}-tofu-state"
    url = f"gs://{bucket}"
    try:
        runner.run(["gcloud", "storage", "buckets", "describe", url, "--project", project])
    except SetupError:
        say(f"Creating state bucket {url}...")
        options = [
            f"--location={STATE_LOCATION}",
            "--uniform-bucket-level-access",
            "--public-access-prevention",
        ]
        runner.run(["gcloud", "storage", "buckets", "create", url, "--project", project, *options])
        update = ["gcloud", "storage", "buckets", "update", url, "--versioning"]
        runner.run([*update, f"--lifecycle-file={_lifecycle_file()}"])
    return bucket


def _lifecycle_file() -> str:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as out:
        json.dump(LIFECYCLE, out)
    return out.name
