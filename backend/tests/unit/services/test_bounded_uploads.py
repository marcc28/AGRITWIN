"""No provider calls: enforce upload memory bounds before storage/row creation."""

import importlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException


@pytest.fixture
def storage_module(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.invalid")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_dummy_test_only")
    module = importlib.import_module("services.supabase_storage_service")
    monkeypatch.setattr(module, "create_client", MagicMock())
    return module


@pytest.mark.asyncio
async def test_size_read_is_bounded_and_rejects_before_storage(storage_module):
    limit = storage_module.MAX_IMAGE_BYTES
    upload = SimpleNamespace(read=AsyncMock(return_value=b"x" * (limit + 1)))
    service = storage_module.SupabaseService()
    upload.content_type = "image/png"
    with pytest.raises(HTTPException) as error:
        await service.upload_product_image(upload, uuid4())
    assert error.value.status_code == 413
    upload.read.assert_awaited_once_with(limit + 1)
    service.supabase.storage.from_.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("size", [1, 5 * 1024 * 1024])
async def test_allowed_content_is_preserved(storage_module, size):
    content = b"x" * size
    upload = SimpleNamespace(read=AsyncMock(return_value=content))
    assert await storage_module.read_bounded_image(upload) == content
    upload.read.assert_awaited_once_with(storage_module.MAX_IMAGE_BYTES + 1)


@pytest.mark.asyncio
async def test_news_rejects_oversize_before_database_write(storage_module):
    from api.v1 import anunces

    service = AsyncMock()
    upload = SimpleNamespace(
        read=AsyncMock(return_value=b"x" * (storage_module.MAX_IMAGE_BYTES + 1)), seek=AsyncMock()
    )
    with pytest.raises(HTTPException) as error:
        await anunces.create_anunce(title="Local fixture", image=upload, service=service)
    assert error.value.status_code == 413
    service.create_anunce.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("validator", ["_validate_product_images", "_validate_new_product_images"])
async def test_market_validation_bounds_read_before_rejection(storage_module, validator):
    from api.v1 import content_market

    upload = SimpleNamespace(
        filename="test.png",
        content_type="image/png",
        read=AsyncMock(return_value=b"x" * (content_market.MAX_PRODUCT_IMAGE_SIZE + 1)),
        seek=AsyncMock(),
    )
    with pytest.raises(HTTPException) as error:
        await getattr(content_market, validator)([upload])
    assert error.value.status_code == 413
    upload.read.assert_awaited_once_with(content_market.MAX_PRODUCT_IMAGE_SIZE + 1)
