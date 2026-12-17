from types import SimpleNamespace

import pytest

from services.crop_names import crop_name_forms


class Catalog:
    def __init__(self, crops):
        self._crops = crops

    async def all(self):
        return self._crops


@pytest.mark.asyncio
async def test_a_catalan_crop_name_is_translated_from_english(monkeypatch):
    crop = SimpleNamespace(
        fao_id="0356",
        name="Tomate",
        english_name="Tomato",
        aliases=("Tomate", "Tomato"),
    )
    monkeypatch.setattr(
        "services.crop_names.fao_crop_catalog",
        Catalog([crop]),
    )

    async def translate(content, language, source_language=None, note=None):
        assert content == {"0": "Tomato"}
        assert language == "ca"
        assert source_language == "en"
        assert note
        return {"0": "Tomàquet"}

    monkeypatch.setattr(
        "services.crop_names._translation_service",
        lambda: SimpleNamespace(translate=translate),
    )

    forms = await crop_name_forms([("356", "Tomate")], "ca")

    assert forms == [{"es": "Tomate", "en": "Tomato", "ca": "Tomàquet"}]


@pytest.mark.asyncio
async def test_a_copied_spanish_name_is_not_used_as_the_translation(monkeypatch):
    crop = SimpleNamespace(
        fao_id="0356",
        name="Tomate",
        english_name="Tomato",
        aliases=(),
    )
    monkeypatch.setattr(
        "services.crop_names.fao_crop_catalog",
        Catalog([crop]),
    )
    calls = []

    async def translate(content, language, source_language=None, note=None):
        calls.append((content, source_language))
        if source_language == "en":
            return {"0": "Tomate"}
        return {"0": "Tomàquet"}

    monkeypatch.setattr(
        "services.crop_names._translation_service",
        lambda: SimpleNamespace(translate=translate),
    )

    forms = await crop_name_forms([("0356", "Tomate")], "ca")

    assert forms[0]["ca"] == "Tomàquet"
    assert calls == [({"0": "Tomato"}, "en"), ({"0": "Tomate"}, "es")]
