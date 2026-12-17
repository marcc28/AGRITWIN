"""Crop names follow the app language.

The FAO list is stored in Spanish. English names come from the same catalog.
Catalan and Italian are translated from those Spanish names and kept in the
shared translation memory, so a garden does not ask the translator again for
a crop it already showed.
"""

import logging
import re

from services.fao_crop_catalog import fao_crop_catalog
from services.translation_memory import recall, remember

logger = logging.getLogger(__name__)


def requested_language(value: str | None) -> str | None:
    """First language tag of an Accept-Language header, or nothing usable."""
    if not value:
        return None
    tag = value.split(",")[0].split(";")[0].strip().replace("_", "-")
    if not tag or tag == "*":
        return None
    base = tag.split("-")[0].lower()
    if not base.isalpha() or not 2 <= len(base) <= 3:
        return None
    return base


def _translation_service():
    # Same hook the crop search uses, so tests can replace one translator.
    from api.v1.crops import _get_translation_service

    return _get_translation_service()


async def _names_by_fao_id() -> dict[str, tuple[str, str | None]]:
    try:
        crops = await fao_crop_catalog.all()
    except Exception:
        logger.exception("FAO crop names are unavailable for translation")
        return {}
    return {crop.fao_id: (crop.name, crop.english_name) for crop in crops}


async def _translate_from_spanish(names: list[str], language: str) -> list[str]:
    missing = [
        name
        for name in dict.fromkeys(names)
        if recall("es", language, name) is None
    ]
    if missing:
        try:
            translated = await _translation_service().translate(
                {str(index): name for index, name in enumerate(missing)},
                language,
                source_language="es",
            )
        except Exception:
            logger.exception("Crop name translation failed")
            translated = None
        if isinstance(translated, dict):
            for index, name in enumerate(missing):
                value = translated.get(str(index))
                if isinstance(value, str) and value.strip():
                    remember("es", language, name, value)
    return [recall("es", language, name) or name for name in names]


async def localize_crop_names(
    rows: list[tuple[str | None, str, str | None]],
    language: str,
) -> list[str]:
    """Rows are (fao id, Spanish name, English name when it is already known)."""
    base = requested_language(language) or "es"
    if base == "es":
        return [name for _, name, _ in rows]
    if base == "en":
        return [english or name for _, name, english in rows]
    return await _translate_from_spanish([name for _, name, _ in rows], base)


async def crop_name_forms(
    rows: list[tuple[str | None, str]],
    language: str,
) -> list[dict[str, str]]:
    """Spanish and English names, plus the reader's language when it differs.

    Rows are (fao id, name saved on the crop). The stored Spanish name is
    always present. Catalan and Italian are asked only for that reader.
    """
    if not rows:
        return []
    known = await _names_by_fao_id()
    by_spanish = {
        spanish.casefold(): (spanish, english) for _, (spanish, english) in known.items()
    }
    forms: list[dict[str, str]] = []
    spanish_names: list[str] = []
    for fao_id, stored in rows:
        catalog = known.get(fao_id) if fao_id else None
        if catalog is None:
            catalog = by_spanish.get(stored.casefold())
        spanish, english = catalog if catalog else (stored, None)
        form = {"es": spanish}
        if english and english.casefold() != spanish.casefold():
            form["en"] = english
        forms.append(form)
        spanish_names.append(spanish)
    base = requested_language(language) or "es"
    if base in ("ca", "it"):
        labels = await _translate_from_spanish(spanish_names, base)
        for form, label in zip(forms, labels, strict=True):
            if label and label.casefold() != form["es"].casefold():
                form[base] = label
    return forms


def rename_crops(text: str | None, forms: list[dict[str, str]], language: str) -> str | None:
    """Put the crop names of a sentence in the reader's language."""
    if not text or not forms:
        return text
    base = requested_language(language) or "es"
    swaps: list[tuple[str, str]] = []
    for form in forms:
        wanted = form.get(base) or form.get("es")
        if not wanted:
            continue
        for name in form.values():
            if name and name.casefold() != wanted.casefold():
                swaps.append((name, wanted))
    swaps.sort(key=lambda item: len(item[0]), reverse=True)
    result = text
    for source, wanted in swaps:
        result = re.sub(
            rf"(?i)(?<!\w){re.escape(source)}(?!\w)",
            wanted,
            result,
        )
    return result


async def localize_stored_crops(
    rows: list[tuple[str | None, str]],
    language: str,
) -> list[str]:
    """Rows are (fao id, name saved on the crop)."""
    base = requested_language(language) or "es"
    if base == "es" or not rows:
        return [name for _, name in rows]
    known = await _names_by_fao_id()
    spanish: list[str] = []
    english: list[str | None] = []
    for fao_id, name in rows:
        catalog = known.get(fao_id or "")
        spanish.append(catalog[0] if catalog else name)
        english.append(catalog[1] if catalog else None)
    return await localize_crop_names(
        [
            (fao_id, name, label)
            for (fao_id, _), name, label in zip(rows, spanish, english, strict=True)
        ],
        base,
    )
