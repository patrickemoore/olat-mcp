"""An in-memory stand-in for the one Firestore document the session store uses."""

from __future__ import annotations

from typing import Any


class FakeSnapshot:
    def __init__(self, data: dict[str, Any] | None) -> None:
        self.exists = data is not None
        self._data = data or {}

    def get(self, field: str) -> Any:  # noqa: ANN401 - mirrors Firestore's untyped API
        return self._data[field]


class FakeDoc:
    def __init__(self) -> None:
        self.data: dict[str, Any] | None = None

    def get(self) -> FakeSnapshot:
        return FakeSnapshot(self.data)

    def set(self, data: dict[str, Any]) -> None:
        self.data = data

    def delete(self) -> None:
        self.data = None


class FakeClient:
    def __init__(self) -> None:
        self.doc = FakeDoc()
        self.path: list[str] = []

    def collection(self, name: str) -> FakeClient:
        self.path.append(name)
        return self

    def document(self, name: str) -> FakeDoc:
        self.path.append(name)
        return self.doc


class FakeResponse:
    def __init__(self, data: dict[str, Any]) -> None:
        self._data = data

    def raise_for_status(self) -> None:
        pass

    def json(self) -> dict[str, Any]:
        return self._data
