from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api.v1 import product_manager


@pytest.mark.asyncio
@pytest.mark.parametrize("is_manager", [True, False])
async def test_product_manager_route_returns_status(is_manager):
    user = SimpleNamespace(id=uuid4())
    service = AsyncMock()
    service.is_product_manager.return_value = is_manager

    assert await product_manager.is_product_manager(user, service) == {
        "is_product_manager": is_manager
    }
    service.is_product_manager.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_product_manager_service_dependency_closes_session(monkeypatch):
    session = object()
    service = object()
    events = []

    @asynccontextmanager
    async def session_context():
        events.append("open")
        try:
            yield session
        finally:
            events.append("close")

    monkeypatch.setattr(product_manager, "AsyncSessionLocal", session_context)
    monkeypatch.setattr(
        product_manager,
        "ProductManagerService",
        lambda value: service if value is session else None,
    )

    dependency = product_manager.get_product_manager_service()
    assert await anext(dependency) is service
    await dependency.aclose()
    assert events == ["open", "close"]
