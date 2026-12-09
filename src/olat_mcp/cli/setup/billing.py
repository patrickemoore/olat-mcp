"""Link a billing account to the project, helping the user create one if needed."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.cli.setup.runner import say

if TYPE_CHECKING:
    from olat_mcp.cli.setup.runner import Runner

CREATE_URL = "https://console.cloud.google.com/billing/create"


def _strip(name: str) -> str:
    return name.strip().removeprefix("billingAccounts/")


def ensure_billing(runner: Runner, project: str) -> str:
    """Return the project's billing account ID, linking one first if there is none."""
    describe = ["gcloud", "billing", "projects", "describe", project]
    linked = _strip(runner.run([*describe, "--format=value(billingAccountName)"]))
    if linked:
        say(f"Billing account: {linked}")
        return linked
    account = _choose(runner)
    runner.run(["gcloud", "billing", "projects", "link", project, f"--billing-account={account}"])
    say(f"Linked billing account {account}")
    return account


def _open_accounts(runner: Runner) -> list[tuple[str, str]]:
    query = ["--filter=open=true", "--format=value(name,displayName)"]
    out = runner.run(["gcloud", "billing", "accounts", "list", *query])
    rows = [line.split("\t", 1) for line in out.splitlines() if line.strip()]
    return [(_strip(row[0]), row[-1].strip()) for row in rows]


def _choose(runner: Runner) -> str:
    accounts = _open_accounts(runner)
    while not accounts:
        say(f"You need a Google Cloud billing account. Create one at {CREATE_URL}")
        say("Google asks for a card, but olat-mcp stays within the free tier.")
        input("Press Enter once it is created... ")
        accounts = _open_accounts(runner)
    if len(accounts) == 1:
        return accounts[0][0]
    for number, (account, name) in enumerate(accounts, 1):
        say(f"  {number}. {name} ({account})")
    while True:
        answer = input(f"Which billing account (1-{len(accounts)})? ").strip()
        if answer.isdigit() and 1 <= int(answer) <= len(accounts):
            return accounts[int(answer) - 1][0]
