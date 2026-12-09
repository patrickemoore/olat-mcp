from __future__ import annotations

import argparse
import json
from typing import TYPE_CHECKING

import pytest
from setup_fakes import FakeRunner

from olat_mcp import __main__ as cli
from olat_mcp.cli import setup
from olat_mcp.cli.setup import image, state

if TYPE_CHECKING:
    from pathlib import Path

OUTPUTS = {k: {"value": k.upper()} for k in ("service_url", "mcp_url", "owner_code")}
RAW = json.dumps({**OUTPUTS, "claude_connector_link": {"value": "LINK"}})


@pytest.fixture
def infra(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "config"))
    monkeypatch.setenv("XDG_CACHE_HOME", str(tmp_path / "cache"))
    monkeypatch.setattr(image, "latest", lambda: "img@sha256:1")
    folder = tmp_path / "infra"
    folder.mkdir()
    (folder / "main.tf").touch()
    return folder


def args(infra: Path, project: str | None = None) -> argparse.Namespace:
    return argparse.Namespace(project=project, region=None, infra=str(infra))


def runner(**extra: str) -> FakeRunner:
    answers = {
        "gcloud auth list --filter=status:ACTIVE --format=value(account)": "me@x",
        "/bin/tofu -chdir": RAW,
    }
    answers |= {"/bin/tofu version": '{"terraform_version": "1.11.1"}'}
    return FakeRunner(answers | extra, {"gcloud", "tofu"})


def test_fresh_project(infra: Path, capsys: pytest.CaptureFixture[str]) -> None:
    fake = runner(**{"gcloud projects describe": "FAIL", "gcloud billing accounts": "A1\tMine"})
    assert setup.setup(args(infra), fake) == 0
    project = state.load()["project"]
    assert f"gcloud projects create {project} --name=olat-mcp" in fake.calls
    assert f"gcloud billing projects link {project} --billing-account=A1" in fake.calls
    assert 'login --to "SERVICE_URL#OWNER_CODE"' in capsys.readouterr().out


def test_rerun_keeps_project_and_billing(infra: Path) -> None:
    state.save({"project": "olat-mcp-old123"})
    fake = runner(**{"gcloud billing projects describe": "billingAccounts/A9"})
    assert setup.setup(args(infra), fake) == 0
    assert not any("create" in call or "link" in call for call in fake.calls)
    assert any("project_id=olat-mcp-old123 -var billing_account=A9" in c for c in fake.calls)
    assert any(c.endswith("-var image=img@sha256:1") for c in fake.calls)


def test_cli_reaches_setup(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[argparse.Namespace] = []

    def fake_setup(parsed: argparse.Namespace) -> int:
        seen.append(parsed)
        return 0

    monkeypatch.setattr(setup, "setup", fake_setup)
    assert cli.main(["setup", "--project", "p", "--region", "r", "--infra", "i"]) == 0
    assert (seen[0].project, seen[0].region, seen[0].infra) == ("p", "r", "i")
