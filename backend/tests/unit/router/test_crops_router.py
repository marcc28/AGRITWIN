from contextlib import asynccontextmanager
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from api.v1.crops import (
    count_crops,
    create_crop,
    delete_crop,
    get_crop_by_id,
    get_crop_service,
    get_crops,
    search_crops,
    suggest_crops,
    update_crop,
)
from models.crops import CropCreate, CropUpdate


@pytest.fixture
def service():
    return AsyncMock()


@pytest.fixture
def crop():
    return SimpleNamespace(
        id=4,
        name="Ordi",
        scientific_name="Hordeum vulgare",
        category="cereal",
        created_at=datetime(2026, 1, 2, tzinfo=UTC),
    )


@pytest.mark.asyncio
async def test_list_count_and_search_crops(service, crop):
    service.list_crops.return_value = [crop]
    service.count_crops.return_value = 1
    service.search_crops.return_value = [crop]

    assert await get_crops(offset=3, limit=5, name=None, service=service) == [crop]
    service.list_crops.assert_awaited_once_with(offset=3, limit=5, name=None)
    assert await count_crops(service) == {"total": 1}
    service.count_crops.assert_awaited_once()
    assert await search_crops("ord", service) == [crop]
    service.search_crops.assert_awaited_once_with("ord")


@pytest.mark.asyncio
async def test_list_crops_uses_the_name_in_the_reader_language(service, crop, monkeypatch):
    from api.v1 import crops as crops_router

    crop.fao_id = "0356"
    service.list_crops.return_value = [crop]

    async def labels(rows, language):
        assert rows == [("0356", "Ordi")]
        assert language == "ca"
        return ["Ordi català"]

    monkeypatch.setattr(crops_router, "localize_stored_crops", labels)

    listed = await get_crops(offset=0, limit=10, name=None, service=service, language="ca")

    assert listed[0].name == "Ordi català"
    assert listed[0].id == crop.id


@pytest.mark.asyncio
async def test_get_crop_by_id_returns_crop_or_404(service, crop):
    service.get_crop_by_id.return_value = crop
    assert await get_crop_by_id(4, service) is crop
    service.get_crop_by_id.return_value = None
    with pytest.raises(HTTPException) as error:
        await get_crop_by_id(404, service)
    assert error.value.status_code == 404


@pytest.mark.asyncio
async def test_create_crop_returns_created_crop(service, crop):
    service.resolve_fao_crop.return_value = crop
    payload = CropCreate(name="Ordi", fao_id="0012")
    assert await create_crop(payload, service) is crop
    service.resolve_fao_crop.assert_awaited_once_with("0012", "Ordi")


@pytest.mark.asyncio
async def test_create_crop_maps_value_error_to_conflict(service):
    service.resolve_fao_crop.side_effect = ValueError("unknown crop")
    with pytest.raises(HTTPException) as error:
        await create_crop(CropCreate(name="Ordi", fao_id="9999"), service)
    assert error.value.status_code == 400
    assert error.value.detail == "unknown crop"


@pytest.mark.asyncio
async def test_update_crop_covers_success_missing_and_conflict(service, crop):
    service.update_crop.return_value = crop
    payload = CropUpdate(category="grain")
    assert await update_crop(4, payload, service) is crop
    service.update_crop.assert_awaited_once_with(4, {"category": "grain"})

    service.update_crop.return_value = None
    with pytest.raises(HTTPException) as missing:
        await update_crop(404, payload, service)
    assert missing.value.status_code == 404

    service.update_crop.side_effect = ValueError("duplicate")
    with pytest.raises(HTTPException) as conflict:
        await update_crop(4, payload, service)
    assert conflict.value.status_code == 409


@pytest.mark.asyncio
async def test_delete_crop_covers_success_missing_and_conflict(service):
    service.delete_crop.return_value = True
    assert await delete_crop(4, service) is None

    service.delete_crop.return_value = False
    with pytest.raises(HTTPException) as missing:
        await delete_crop(404, service)
    assert missing.value.status_code == 404

    service.delete_crop.side_effect = ValueError("associated")
    with pytest.raises(HTTPException) as conflict:
        await delete_crop(4, service)
    assert conflict.value.status_code == 409


@pytest.mark.asyncio
async def test_crop_service_dependency_closes_session(monkeypatch):
    from api.v1 import crops as crops_router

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

    monkeypatch.setattr(crops_router, "AsyncSessionLocal", session_context)
    monkeypatch.setattr(crops_router, "CropService", lambda session: service)
    dependency = get_crop_service()
    assert await anext(dependency) is service
    assert events == ["open"]
    await dependency.aclose()
    assert events == ["open", "close"]


@pytest.mark.asyncio
async def test_suggest_crops_translates_query_and_uses_requested_page(monkeypatch):
    from api.v1 import crops as crops_router

    translator = AsyncMock(return_value={"query": "tomate"})
    catalog = AsyncMock(
        return_value=[
            SimpleNamespace(
                fao_id="0585",
                name="Tomato",
                scientific_name="Solanum lycopersicum",
            )
        ]
    )
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translator),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    suggestions = await suggest_crops(
        q="Tomàquet",
        offset=20,
        limit=5,
        language="ca-AD",
    )

    assert [item.model_dump() for item in suggestions] == [
        {
            "fao_id": "0585",
            "name": "Tomato",
            "scientific_name": "Solanum lycopersicum",
        }
    ]
    translator.assert_any_await({"query": "Tomàquet"}, "es", source_language="ca-ad")
    assert translator.await_count == 2
    catalog.assert_awaited_once_with(query="tomate", limit=5, offset=20)


@pytest.mark.asyncio
@pytest.mark.parametrize("translation", [{}, {"query": "  "}, "not-a-dict"])
async def test_suggest_crops_falls_back_to_original_query(monkeypatch, translation):
    from api.v1 import crops as crops_router

    translator = AsyncMock(return_value=translation)
    catalog = AsyncMock(return_value=[])
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translator),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    with pytest.raises(HTTPException) as error:
        await suggest_crops("Tomàquet", offset=0, limit=20, language="ca")

    assert error.value.status_code == 404
    catalog.assert_awaited_once_with(query="Tomàquet", limit=20, offset=0)


@pytest.mark.asyncio
async def test_suggest_crops_uses_original_query_when_translation_fails(monkeypatch):
    from api.v1 import crops as crops_router

    translator = AsyncMock(side_effect=RuntimeError("translator unavailable"))
    catalog = AsyncMock(return_value=[])
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translator),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    with pytest.raises(HTTPException) as error:
        await suggest_crops("Tomàquet", offset=0, limit=20, language="ca")

    assert error.value.status_code == 404
    catalog.assert_awaited_once_with(query="Tomàquet", limit=20, offset=0)


@pytest.mark.asyncio
async def test_suggest_crops_maps_catalog_errors_and_skips_spanish_translation(
    monkeypatch,
):
    from api.v1 import crops as crops_router

    translator = AsyncMock()
    catalog = AsyncMock(side_effect=ValueError("catalog unavailable"))
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translator),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    with pytest.raises(HTTPException) as error:
        await suggest_crops("tomate", offset=0, limit=20, language="es-MX")

    assert error.value.status_code == 503
    assert error.value.detail == "catalog unavailable"
    translator.assert_not_awaited()
    catalog.assert_awaited_once_with(query="tomate", limit=20, offset=0)


@pytest.mark.asyncio
async def test_suggest_crops_returns_the_english_catalog_name(monkeypatch):
    from api.v1 import crops as crops_router

    translator = AsyncMock(return_value={"query": "tomate"})
    catalog = AsyncMock(
        return_value=[
            SimpleNamespace(
                fao_id="0356",
                name="Tomate",
                english_name="Tomato",
                scientific_name="Solanum lycopersicum",
            )
        ]
    )
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translator),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    suggestions = await suggest_crops("tomato", offset=0, limit=20, language="en")

    assert suggestions[0].name == "Tomato"
    translator.assert_awaited_once_with({"query": "tomato"}, "es", source_language="en")


@pytest.mark.asyncio
async def test_suggest_crops_translates_result_names(monkeypatch):
    from api.v1 import crops as crops_router

    async def translate(content, language, source_language=None, note=None):
        if "query" in content:
            return {"query": "tomate"}
        assert note
        return {"0": "Tomàquet"}

    catalog = AsyncMock(
        return_value=[
            SimpleNamespace(
                fao_id="0356",
                name="Tomate",
                english_name="Tomato",
                scientific_name="Solanum lycopersicum",
            )
        ]
    )
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translate),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    suggestions = await suggest_crops("tomàquet", offset=0, limit=20, language="ca")

    assert suggestions[0].name == "Tomàquet"
    assert suggestions[0].fao_id == "0356"


@pytest.mark.asyncio
async def test_suggest_crops_reuses_a_translation_it_already_has(monkeypatch):
    from api.v1 import crops as crops_router

    calls = []

    async def translate(content, language, source_language=None, note=None):
        calls.append(content)
        if "query" in content:
            return {"query": "tomate"}
        assert note
        return {"0": "Tomàquet"}

    catalog = AsyncMock(
        return_value=[
            SimpleNamespace(
                fao_id="0356",
                name="Tomate",
                english_name="Tomato",
                scientific_name="Solanum lycopersicum",
            )
        ]
    )
    monkeypatch.setattr(
        crops_router,
        "_get_translation_service",
        lambda: SimpleNamespace(translate=translate),
    )
    monkeypatch.setattr(crops_router.fao_crop_catalog, "search", catalog)

    first = await suggest_crops("tomàquet", offset=0, limit=20, language="ca")
    second = await suggest_crops("tomàquet", offset=0, limit=20, language="ca")

    assert first[0].name == "Tomàquet"
    assert second[0].name == "Tomàquet"
    assert calls == [{"query": "tomàquet"}, {"0": "Tomate"}]
