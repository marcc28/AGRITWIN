import httpx
import pytest

from services.crop_names import localize_fao_crops
from services.fao_crop_catalog import FaoCropCatalog, bundled_crops


@pytest.mark.asyncio
async def test_offline_snapshot_browses_and_localizes_in_app_languages(monkeypatch):
    catalog = FaoCropCatalog()

    class Offline:
        async def __aenter__(self):
            raise httpx.ConnectError("offline")

        async def __aexit__(self, *args):
            pass

    monkeypatch.setattr("services.fao_crop_catalog.httpx.AsyncClient", lambda **kwargs: Offline())
    page = await catalog.search("", limit=5)
    assert len(page) == 5
    tomato = (await catalog.search("tomàquet"))[0]
    assert tomato.fao_id == "0356"
    for language, expected in {
        "ca": "Tomàquet",
        "es": "Tomate",
        "en": "Tomato",
        "it": "Pomodoro",
    }.items():
        assert await localize_fao_crops([tomato], language) == [expected]
    assert len({crop.fao_id for crop in bundled_crops()}) == 219
