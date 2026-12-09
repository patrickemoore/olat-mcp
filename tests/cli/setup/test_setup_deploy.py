from __future__ import annotations

import json
from pathlib import Path

import pytest
from setup_fakes import FakeRunner

from olat_mcp.cli.setup import deploy
from olat_mcp.cli.setup.runner import SetupError

VALUES = {
    "service_url": "https://s.run.app",
    "mcp_url": "https://s.run.app/mcp",
    "claude_connector_link": "https://claude.ai/x",
    "owner_code": "ABCD-1234",
}
RAW = json.dumps({k: {"value": v, "sensitive": k == "owner_code"} for k, v in VALUES.items()})


def test_init_apply_output_with_token() -> None:
    runner = FakeRunner({"gcloud auth print-access-token": "tok", "tofu -chdir=i output": RAW})
    target = deploy.Target("p1", "AAA", "europe-west1")
    assert deploy.deploy(runner, "tofu", Path("i"), target) == VALUES
    assert runner.calls[1:] == [
        "tofu -chdir=i init -input=false -reconfigure",
        (
            "tofu -chdir=i apply -auto-approve -input=false -var project_id=p1"
            " -var billing_account=AAA -var region=europe-west1"
        ),
        "tofu -chdir=i output -json",
    ]
    assert runner.envs[1:] == [{"GOOGLE_OAUTH_ACCESS_TOKEN": "tok"}] * 3
    assert runner.streamed == [runner.calls[2]]


def test_region_is_optional() -> None:
    args = deploy.apply_args("tofu", Path("i"), deploy.Target("p1", "AAA"))
    assert not any(a.startswith("region=") for a in args)


def test_missing_outputs() -> None:
    with pytest.raises(SetupError, match="no mcp_url, owner_code output"):
        deploy.outputs(json.dumps({"service_url": {"value": "u"}, "claude_connector_link": {}}))


def test_failed_apply_is_retried_once(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("time.sleep", lambda _s: None)
    runner = FakeRunner({"tofu -chdir=i apply": ["FAIL", ""]})
    deploy.apply(runner, ["tofu", "-chdir=i", "apply"], {})
    assert runner.streamed == ["tofu -chdir=i apply"] * 2
    with pytest.raises(SetupError):
        deploy.apply(FakeRunner({"tofu": "FAIL"}), ["tofu", "apply"], {})
