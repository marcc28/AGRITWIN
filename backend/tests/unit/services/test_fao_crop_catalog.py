from unittest.mock import AsyncMock, Mock

import httpx
import pytest

from services.fao_crop_catalog import FaoCropCatalog, parse_fao_crops


def test_fao_rows_deduplicate_by_id_and_preserve_name_aliases():
    rows = parse_fao_crops(
        [
            {
                "id": "0007",
                "name": "Amarante",
                "crop_scientific_name": "Amaranthus",
                "crop_family": "CEREALS",
            },
            {"id": "0007", "name": "Amaranthus"},
            {"id": "0008", "name": "Tomate"},
            {"id": "", "name": "Invalid"},
        ]
    )
    assert len(rows) == 2
    assert rows[0].fao_id == "0007"
    assert rows[0].aliases == ("Amarante", "Amaranthus")
    assert rows[0].scientific_name == "Amaranthus"


def test_fao_rejects_non_list_payload_and_skips_malformed_rows():
    with pytest.raises(ValueError, match="invalid crop list"):
        parse_fao_crops({"crops": []})
    assert parse_fao_crops([None, {}, {"id": "3"}, {"name": "Wheat"}]) == []


@pytest.mark.asyncio
async def test_search_matches_accents_and_never_invents_an_unknown_crop(monkeypatch):
    catalog = FaoCropCatalog()
    catalog._crops = parse_fao_crops([{"id": "001", "name": "Épinard"}])
    catalog._expires_at = float("inf")
    assert [crop.fao_id for crop in await catalog.search("epin")] == ["001"]
    assert await catalog.search("not a crop") == []
    assert await catalog.search("e") == []


@pytest.mark.asyncio
async def test_search_sorts_prefixes_and_get_finds_only_catalogue_ids():
    catalog = FaoCropCatalog()
    catalog._crops = parse_fao_crops(
        [
            {"id": "1", "name": "Spring wheat"},
            {"id": "2", "name": "Wheat"},
            {"id": "3", "name": "Wheatgrass"},
        ]
    )
    catalog._expires_at = float("inf")
    assert [crop.fao_id for crop in await catalog.search("wheat", limit=2)] == ["2", "3"]
    assert (await catalog.get("1")).name == "Spring wheat"
    assert await catalog.get("missing") is None


@pytest.mark.asyncio
async def test_catalog_uses_cache_when_fao_is_temporarily_unavailable(monkeypatch):
    catalog = FaoCropCatalog()
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = [{"id": "0356", "name": "Tomate"}]
    client = AsyncMock()
    client.get.return_value = response
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None
    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **_kwargs: client)
    assert (await catalog.all())[0].name == "Tomate"
    assert (await catalog.all())[0].fao_id == "0356"
    assert client.get.await_count == 1
    catalog._expires_at = 0
    client.get.side_effect = httpx.ConnectError("offline")
    assert (await catalog.all())[0].name == "Tomate"
    assert client.get.await_count == 2


@pytest.mark.asyncio
async def test_catalog_fails_closed_when_fao_has_no_usable_crops(monkeypatch):
    catalog = FaoCropCatalog()
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = [{"name": "Missing ID"}]
    client = AsyncMock()
    client.get.return_value = response
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None
    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **_kwargs: client)
    with pytest.raises(ValueError, match="temporarily unavailable"):
        await catalog.all()
