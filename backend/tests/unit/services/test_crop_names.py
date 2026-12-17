from types import SimpleNamespace

import pytest

from services.crop_names import (
    _fao_keys,
    _label_for,
    crop_name_forms,
    localize_crop_names,
    localize_stored_crops,
    rename_crops,
    requested_language,
)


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


def test_a_language_header_needs_a_real_tag():
    assert requested_language(None) is None
    assert requested_language("*,es") is None
    assert requested_language("e") is None
    assert requested_language("1234") is None
    assert requested_language("en-US,es;q=0.5") == "en"


def test_a_missing_fao_id_has_no_catalog_keys():
    assert _fao_keys(None) == []
    assert _fao_keys("") == []


@pytest.mark.asyncio
async def test_crop_names_stay_spanish_when_the_catalog_or_translator_fails(monkeypatch):
    class Broken:
        async def all(self):
            raise RuntimeError("catalog down")

    monkeypatch.setattr("services.crop_names.fao_crop_catalog", Broken())

    def boom():
        raise RuntimeError("translator down")

    monkeypatch.setattr("services.crop_names._translation_service", boom)

    assert await crop_name_forms([("0356", "Tomate")], "es") == [{"es": "Tomate"}]
    assert await localize_crop_names([("0356", "Tomate", "Tomato")], "ca") == ["Tomate"]
    assert await localize_crop_names([("0356", "Tomate", "Tomato")], "es") == ["Tomate"]


@pytest.mark.asyncio
async def test_a_label_uses_the_catalog_and_ignores_a_copied_name(monkeypatch):
    async def copy(content, language, source_language=None, note=None):
        return {"0": content["0"]}

    monkeypatch.setattr(
        "services.crop_names._translation_service",
        lambda: SimpleNamespace(translate=copy),
    )

    assert await _label_for("Tomate", "Tomato", "es") == "Tomate"
    assert await _label_for("Tomate", "Tomato", "en") == "Tomato"
    assert await _label_for("Tomate", "Tomato", "ca") is None


@pytest.mark.asyncio
async def test_a_stored_name_finds_the_catalog_entry_and_keeps_unknown_crops(monkeypatch):
    crop = SimpleNamespace(fao_id="0356", name="Tomate", english_name="Tomato", aliases=())
    monkeypatch.setattr("services.crop_names.fao_crop_catalog", Catalog([crop]))

    assert await crop_name_forms([], "ca") == []
    forms = await crop_name_forms([("0000", "tomate")], "en")
    assert forms == [{"es": "Tomate", "en": "Tomato"}]
    assert rename_crops("Hola Tomate", [{}], "ca") == "Hola Tomate"
    assert await localize_stored_crops([], "ca") == []
    assert await localize_stored_crops([("356", "Tomate")], "es") == ["Tomate"]
    assert await localize_stored_crops([("356", "Tomate"), (None, "Otro")], "en") == [
        "Tomato",
        "Otro",
    ]
