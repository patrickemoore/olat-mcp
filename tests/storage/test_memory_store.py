from olat_mcp.client.session import SessionState
from olat_mcp.storage.memory import MemorySessionStore


def test_memory_store() -> None:
    store = MemorySessionStore()
    assert store.load() is None
    state = SessionState([])
    store.save(state)
    assert store.load() is state
    store.clear()
    assert store.load() is None
