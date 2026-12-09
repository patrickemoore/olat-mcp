from __future__ import annotations

import pytest
from hosted_env import BASE, ENV, SETTINGS

from olat_mcp.server.hosted.settings import HostedSettings


def test_settings_from_env() -> None:
    assert SETTINGS.base_url == BASE
    assert SETTINGS.owner_code == "owner-code-that-is-long-enough"
    assert SETTINGS.google_cloud_project == "my-project"


def test_settings_name_what_is_missing() -> None:
    env = dict(ENV, OLAT_MCP_SESSION_KEY="")
    del env["GOOGLE_CLOUD_PROJECT"]
    with pytest.raises(ValueError, match="OLAT_MCP_SESSION_KEY, GOOGLE_CLOUD_PROJECT"):
        HostedSettings.from_env(env)
