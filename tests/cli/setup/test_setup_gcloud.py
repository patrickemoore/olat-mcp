from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
from setup_fakes import FakeRunner

from olat_mcp.cli.setup import gcloud
from olat_mcp.cli.setup.runner import SetupError

ACCOUNT = "gcloud auth list --filter=status:ACTIVE --format=value(account)"


def test_missing_gcloud_points_to_cloud_shell() -> None:
    with pytest.raises(SetupError, match="Cloud Shell"):
        gcloud.ensure_account(FakeRunner(tools=set()))


def test_signed_in_account_is_used() -> None:
    runner = FakeRunner({ACCOUNT: "me@example.com"})
    gcloud.ensure_account(runner)
    assert runner.streamed == []


def test_signs_in_when_no_account(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CLOUD_SHELL", raising=False)
    runner = FakeRunner({ACCOUNT: ["", "me@example.com"]})
    gcloud.ensure_account(runner)
    assert runner.streamed == ["gcloud auth login"]
    assert runner.calls.count(ACCOUNT) == 2


def test_cloud_shell_without_credentials_explains(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUD_SHELL", "true")
    with pytest.raises(SetupError, match="ephemeral mode"):
        gcloud.ensure_account(FakeRunner({ACCOUNT: ""}))


def test_new_project_id() -> None:
    assert re.fullmatch(r"olat-mcp-[a-z0-9]{6}", gcloud.new_project_id())


def test_existing_project_is_not_created() -> None:
    runner = FakeRunner()
    gcloud.ensure_project(runner, "p1")
    assert runner.calls == ["gcloud projects describe p1 --format=value(projectId)"]


def test_missing_project_is_created() -> None:
    runner = FakeRunner({"gcloud projects describe": "FAIL"})
    gcloud.ensure_project(runner, "p1")
    assert runner.calls[-1] == "gcloud projects create p1 --name=olat-mcp"


def test_enable_bootstrap_apis() -> None:
    runner = FakeRunner()
    gcloud.enable_apis(runner, "p1")
    assert runner.calls == [
        (
            "gcloud services enable cloudresourcemanager.googleapis.com"
            " serviceusage.googleapis.com storage.googleapis.com --project p1"
        )
    ]


def test_existing_bucket() -> None:
    runner = FakeRunner()
    assert gcloud.ensure_bucket(runner, "p1") == "p1-tofu-state"
    assert runner.calls == ["gcloud storage buckets describe gs://p1-tofu-state --project p1"]


def test_bucket_is_created_versioned_in_free_region() -> None:
    runner = FakeRunner({"gcloud storage buckets describe": "FAIL"})
    gcloud.ensure_bucket(runner, "p1")
    path = runner.calls[2].rpartition("=")[2]
    assert runner.calls[1:] == [
        (
            "gcloud storage buckets create gs://p1-tofu-state --project p1"
            " --location=us-central1 --uniform-bucket-level-access --public-access-prevention"
        ),
        f"gcloud storage buckets update gs://p1-tofu-state --versioning --lifecycle-file={path}",
    ]
    assert json.loads(Path(path).read_text()) == gcloud.LIFECYCLE
