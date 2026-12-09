from olat_mcp.client.session import Cookie, SessionState


def test_round_trip() -> None:
    state = SessionState([Cookie("JSESSIONID", "abc")])
    again = SessionState.from_json(state.to_json())
    assert again == state
    assert state.window_id.isdigit()


def test_from_browser_cookies_keeps_only_olat() -> None:
    state = SessionState.from_browser_cookies(
        [
            {"name": "JSESSIONID", "value": "s", "domain": "lms.uzh.ch", "path": "/"},
            {"name": "_shibsession", "value": "e", "domain": ".eduid.ch", "path": "/"},
            {"name": "x", "value": "y", "domain": ".lms.uzh.ch", "path": "/auth"},
        ]
    )
    assert state.cookies == [Cookie("JSESSIONID", "s"), Cookie("x", "y", path="/auth")]
    assert state.signed_in_at is not None
    assert SessionState.from_json(state.to_json()).signed_in_at == state.signed_in_at


def test_jar_round_trip() -> None:
    state = SessionState([Cookie("JSESSIONID", "abc", path="/auth")])
    jar = state.jar()
    jar.set("fresh", "1", domain="lms.uzh.ch")
    state.update(jar)
    assert {c.name for c in state.cookies} == {"JSESSIONID", "fresh"}
