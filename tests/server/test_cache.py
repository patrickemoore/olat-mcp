from olat_mcp.server.cache import TtlCache


def test_values_expire() -> None:
    now = [0.0]
    cache: TtlCache[str, int] = TtlCache(10, clock=lambda: now[0])
    assert cache.put("a", 1) == 1
    now[0] = 9.9
    assert cache.get("a") == 1
    now[0] = 10.0
    assert cache.get("a") is None
    assert cache.get("a") is None


def test_least_recently_used_goes_first() -> None:
    cache: TtlCache[str, int] = TtlCache(10, size=2)
    cache.put("a", 1)
    cache.put("b", 2)
    cache.get("a")
    cache.put("c", 3)
    assert (cache.get("a"), cache.get("b"), cache.get("c")) == (1, None, 3)
