"""Strings already translated, kept for the life of the process.

Crop names, market names and search words do not change. A later request
reuses the translation instead of asking the model again. A failed or empty
answer is not stored, so the next request can try again.
"""

_memory: dict[tuple[str, str, str], str] = {}


def recall(source_language: str, target_language: str, text: str) -> str | None:
    return _memory.get((source_language, target_language, text.casefold()))


def remember(
    source_language: str,
    target_language: str,
    text: str,
    translated: str,
) -> None:
    cleaned = translated.strip()
    if cleaned:
        _memory[(source_language, target_language, text.casefold())] = cleaned


def clear_translation_memory() -> None:
    _memory.clear()
