from unittest.mock import AsyncMock, Mock, call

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
    assert client.get.await_count == 2
    client.get.assert_any_await(
        "https://api-cropcalendar.apps.fao.org/api/v1/crops",
        params={"language": "es"},
    )
    catalog._expires_at = 0
    client.get.side_effect = httpx.ConnectError("offline")
    assert (await catalog.all())[0].name == "Tomate"
    assert client.get.await_count == 3


@pytest.mark.asyncio
async def test_catalog_keeps_spanish_names_and_searches_english_aliases(monkeypatch):
    catalog = FaoCropCatalog()
    spanish = Mock()
    spanish.json.return_value = [
        {"id": "0283", "name": "Patata"},
        {"id": "0202", "name": "Lechuga"},
    ]
    english = Mock()
    english.json.return_value = [
        {"id": "0283", "name": "Potato"},
        {"id": "0202", "name": "Lettuce"},
    ]
    client = AsyncMock()
    client.get.side_effect = [spanish, english]
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None
    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **_kwargs: client)

    assert [(crop.fao_id, crop.name) for crop in await catalog.search("patata")] == [
        ("0283", "Patata")
    ]
    assert [(crop.fao_id, crop.name) for crop in await catalog.search("potato")] == [
        ("0283", "Patata")
    ]
    assert [(crop.fao_id, crop.name) for crop in await catalog.search("lechuga")] == [
        ("0202", "Lechuga")
    ]
    assert (await catalog.get("0283")).english_name == "Potato"
    assert (await catalog.get("0202")).english_name == "Lettuce"
    assert client.get.await_args_list == [
        call(
            "https://api-cropcalendar.apps.fao.org/api/v1/crops",
            params={"language": "es"},
        ),
        call(
            "https://api-cropcalendar.apps.fao.org/api/v1/crops",
            params={"language": "en"},
        ),
    ]


@pytest.mark.asyncio
async def test_catalog_still_serves_spanish_names_if_english_request_fails(monkeypatch):
    catalog = FaoCropCatalog()
    spanish = Mock()
    spanish.json.return_value = [{"id": "0283", "name": "Patata"}]
    client = AsyncMock()
    client.get.side_effect = [spanish, httpx.ConnectError("English unavailable")]
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None
    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **_kwargs: client)

    assert [(crop.fao_id, crop.name) for crop in await catalog.search("patata")] == [
        ("0283", "Patata")
    ]


@pytest.mark.asyncio
async def test_catalog_uses_verified_snapshot_when_fao_has_no_usable_crops(monkeypatch):
    catalog = FaoCropCatalog()
    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = [{"name": "Missing ID"}]
    client = AsyncMock()
    client.get.return_value = response
    client.__aenter__.return_value = client
    client.__aexit__.return_value = None
    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **_kwargs: client)
    crops = await catalog.all()
    assert len(crops) > 100
    tomato = next(crop for crop in crops if crop.fao_id == "0356")
    assert dict(tomato.localized_names)["ca"] == "Tomàquet"
