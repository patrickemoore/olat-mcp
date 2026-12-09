from __future__ import annotations

from typing import TYPE_CHECKING

from setup_fakes import FakeRunner

from olat_mcp.cli.setup import billing

if TYPE_CHECKING:
    import pytest

DESCRIBE = "gcloud billing projects describe"
LIST = "gcloud billing accounts list"
LINK = "gcloud billing projects link p1 --billing-account="


def answer(monkeypatch: pytest.MonkeyPatch, *replies: str) -> list[str]:
    prompts: list[str] = []
    queue = list(replies)

    def fake_input(prompt: str) -> str:
        prompts.append(prompt)
        return queue.pop(0)

    monkeypatch.setattr("builtins.input", fake_input)
    return prompts


def test_linked_account_is_kept() -> None:
    runner = FakeRunner({DESCRIBE: "billingAccounts/AAA-111"})
    assert billing.ensure_billing(runner, "p1") == "AAA-111"
    assert len(runner.calls) == 1


def test_single_account_is_linked() -> None:
    runner = FakeRunner({LIST: "billingAccounts/AAA-111\tMy account\n"})
    assert billing.ensure_billing(runner, "p1") == "AAA-111"
    assert runner.calls[-1] == LINK + "AAA-111"


def test_no_account_waits_for_one(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    prompts = answer(monkeypatch, "")
    runner = FakeRunner({LIST: ["", "BBB-222\tNew"]})
    assert billing.ensure_billing(runner, "p1") == "BBB-222"
    assert len(prompts) == 1
    err = capsys.readouterr().err
    assert billing.CREATE_URL in err
    assert "free tier" in err


def test_many_accounts_are_a_choice(monkeypatch: pytest.MonkeyPatch) -> None:
    prompts = answer(monkeypatch, "x", "3", "2")
    runner = FakeRunner({LIST: "billingAccounts/A\tOne\nbillingAccounts/B\tTwo\n"})
    assert billing.ensure_billing(runner, "p1") == "B"
    assert prompts == ["Which billing account (1-2)? "] * 3
    assert runner.calls[-1] == LINK + "B"
