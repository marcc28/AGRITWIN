"""Crop names follow the app language.

The FAO list is stored in Spanish. English names come from the same catalog.
Catalan and Italian are translated from those Spanish names and kept in memory,
so a garden does not ask the translator again for a crop it already showed.
"""

import logging

from services.fao_crop_catalog import fao_crop_catalog

logger = logging.getLogger(__name__)

_translations: dict[tuple[str, str], str] = {}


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
    missing = [name for name in dict.fromkeys(names) if (language, name) not in _translations]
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
                    _translations[(language, name)] = value.strip()
    return [_translations.get((language, name), name) for name in names]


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
        [(fao_id, name, label) for (fao_id, _), name, label in zip(rows, spanish, english)],
        base,
    )
