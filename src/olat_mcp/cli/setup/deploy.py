"""Run OpenTofu init, apply and output with the user's gcloud access token."""

from __future__ import annotations

import json
import time
from typing import TYPE_CHECKING, NamedTuple

from olat_mcp.cli.setup.runner import SetupError, say

if TYPE_CHECKING:
    from pathlib import Path

    from olat_mcp.cli.setup.runner import Runner

# A fresh project often fails its first apply on things Google is still switching on
# (an API that was just enabled, a new service account), so one retry is built in.
RETRY_AFTER = 60.0
OUTPUTS = ("service_url", "mcp_url", "claude_connector_link", "owner_code")


class Target(NamedTuple):
    """Where to deploy."""

    project: str
    billing_account: str
    region: str | None = None
    image: str | None = None


def apply_args(tofu: str, folder: Path, target: Target) -> list[str]:
    """The ``tofu apply`` command line for ``target``."""
    args = [tofu, f"-chdir={folder}", "apply", "-auto-approve", "-input=false"]
    args += ["-var", f"project_id={target.project}"]
    args += ["-var", f"billing_account={target.billing_account}"]
    if target.region:
        args += ["-var", f"region={target.region}"]
    if target.image:
        args += ["-var", f"image={target.image}"]
    return args


def deploy(runner: Runner, tofu: str, folder: Path, target: Target) -> dict[str, str]:
    """Apply the configuration in ``folder`` and return its outputs."""
    # The google provider and the gcs backend both read this, so no ADC login is needed.
    env = {"GOOGLE_OAUTH_ACCESS_TOKEN": runner.run(["gcloud", "auth", "print-access-token"])}
    chdir = f"-chdir={folder}"
    say("Preparing OpenTofu...")
    runner.run([tofu, chdir, "init", "-input=false", "-reconfigure"], env=env)
    say("Deploying; this takes a few minutes...")
    apply(runner, apply_args(tofu, folder, target), env)
    return outputs(runner.run([tofu, chdir, "output", "-json"], env=env))


def apply(runner: Runner, args: list[str], env: dict[str, str]) -> None:
    """Run ``tofu apply``, once more after a pause if the first attempt fails."""
    try:
        runner.run(args, env=env, capture=False)
    except SetupError:
        say(f"Google Cloud is still setting up the project; retrying in {RETRY_AFTER:.0f}s...")
        time.sleep(RETRY_AFTER)
        runner.run(args, env=env, capture=False)


def outputs(raw: str) -> dict[str, str]:
    """The values of :data:`OUTPUTS` in ``tofu output -json`` text."""
    data = json.loads(raw)
    missing = [name for name in OUTPUTS if name not in data]
    if missing:
        msg = f"the deployment has no {', '.join(missing)} output; run setup again to update it"
        raise SetupError(msg)
    return {name: str(data[name]["value"]) for name in OUTPUTS}
