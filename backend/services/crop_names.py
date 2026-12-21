"""Crop names follow the app language.

The FAO list is stored in Spanish. English names come from the same catalog.
Catalan and Italian are translated from those Spanish names and kept in the
shared translation memory, so a garden does not ask the translator again for
a crop it already showed.
"""

import logging
import re

from services.fao_crop_catalog import fao_crop_catalog
from services.translation_memory import mark_unchanged, recall, remember, was_unchanged

logger = logging.getLogger(__name__)

# Shown to the model only for a crop name, not for a whole sentence.
CROP_NAME_NOTE = (
    "Each value is the name of one crop. Write its everyday name in the target language. "
    "Do not copy the Spanish name when the target language is not Spanish."
)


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


def _fao_keys(fao_id: str | None) -> list[str]:
    if not fao_id:
        return []
    text = str(fao_id).strip()
    keys = [text]
    if text.isdigit():
        keys.append(text.zfill(4))
        keys.append(str(int(text)))
    return list(dict.fromkeys(keys))


async def _names_by_fao_id() -> dict[str, tuple[str, str | None]]:
    try:
        crops = await fao_crop_catalog.all()
    except Exception:
        logger.exception("FAO crop names are unavailable for translation")
        return {}
    known: dict[str, tuple[str, str | None]] = {}
    for crop in crops:
        entry = (crop.name, crop.english_name)
        for key in _fao_keys(crop.fao_id):
            known[key] = entry
    return known


async def _translate_names(
    names: list[str],
    language: str,
    source_language: str,
    *,
    note: str | None = None,
) -> list[str]:
    pending = [
        name
        for name in dict.fromkeys(names)
        if recall(source_language, language, name) is None
        and not was_unchanged(source_language, language, name)
    ]
    if pending:
        try:
            translated = await _translation_service().translate(
                {str(index): name for index, name in enumerate(pending)},
                language,
                source_language=source_language,
                note=note,
            )
        except Exception:
            logger.exception("Crop name translation failed")
            translated = None
        if isinstance(translated, dict):
            for index, name in enumerate(pending):
                value = translated.get(str(index))
                cleaned = value.strip() if isinstance(value, str) else ""
                if not cleaned or cleaned.casefold() == name.casefold():
                    mark_unchanged(source_language, language, name)
                    continue
                remember(source_language, language, name, cleaned)
    return [recall(source_language, language, name) or name for name in names]


async def _translate_from_spanish(names: list[str], language: str) -> list[str]:
    return await _translate_names(names, language, "es", note=CROP_NAME_NOTE)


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


async def localize_fao_crops(crops, language: str) -> list[str]:
    """Localize the offline FAO snapshot and live catalogue in the app language."""
    base = requested_language(language) or "es"
    labels = [dict(getattr(crop, "localized_names", ())).get(base) for crop in crops]
    missing_snapshot = [
        i
        for i, crop in enumerate(crops)
        if getattr(crop, "localized_names", ()) and labels[i] is None
    ]
    if missing_snapshot:
        translated = await _translate_names(
            [crops[i].english_name for i in missing_snapshot], base, "en", note=CROP_NAME_NOTE
        )
        for i, label in zip(missing_snapshot, translated, strict=True):
            labels[i] = label
    live = [i for i, crop in enumerate(crops) if not getattr(crop, "localized_names", ())]
    if live:
        translated = await localize_crop_names(
            [
                (crops[i].fao_id, crops[i].name, getattr(crops[i], "english_name", None))
                for i in live
            ],
            base,
        )
        for i, label in zip(live, translated, strict=True):
            labels[i] = label
    return [label or crop.name for label, crop in zip(labels, crops, strict=True)]


async def _label_for(
    spanish: str,
    english: str | None,
    language: str,
) -> str | None:
    """The crop name in one language. English comes from FAO when the catalog has it."""
    if language == "es":
        return spanish
    if language == "en" and english and english.casefold() != spanish.casefold():
        return english
    # "Tomato" is translated into Catalan more reliably than "Tomate", which the
    # model often copies. A copy is ignored and the other source is tried once.
    attempts: list[tuple[str, str]] = []
    if english and english.casefold() != spanish.casefold() and language != "en":
        attempts.append((english, "en"))
    attempts.append((spanish, "es"))
    for source, source_language in attempts:
        if source_language == language:
            continue
        label = (await _translate_names([source], language, source_language, note=CROP_NAME_NOTE))[
            0
        ]
        if label.casefold() not in {spanish.casefold(), source.casefold()}:
            return label
    return None


async def crop_name_forms(
    rows: list[tuple[str | None, str]],
    language: str,
) -> list[dict[str, str]]:
    """Spanish and English names, plus Catalan or Italian for the reader.

    Rows are (fao id, name saved on the crop). The stored Spanish name is
    always present. `language` chooses which extra name to ask for.
    """
    if not rows:
        return []
    known = await _names_by_fao_id()
    by_spanish = {spanish.casefold(): (spanish, english) for _, (spanish, english) in known.items()}
    forms: list[dict[str, str]] = []
    resolved: list[tuple[str, str | None]] = []
    for fao_id, stored in rows:
        catalog = None
        for key in _fao_keys(fao_id):
            catalog = known.get(key)
            if catalog is not None:
                break
        if catalog is None:
            catalog = by_spanish.get(stored.casefold())
        spanish, english = catalog if catalog else (stored, None)
        form = {"es": spanish}
        if english and english.casefold() != spanish.casefold():
            form["en"] = english
        forms.append(form)
        resolved.append((spanish, english))
    base = requested_language(language) or "es"
    if base != "es":
        for form, (spanish, english) in zip(forms, resolved, strict=True):
            label = await _label_for(spanish, english, base)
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
