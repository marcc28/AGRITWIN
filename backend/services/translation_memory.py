"""Strings already translated, kept for the life of the process.

Crop names, market names and search words do not change. A later request
reuses the translation instead of asking the model again. A failed or empty
answer is not stored, so the next request can try again.
"""

_memory: dict[tuple[str, str, str], str] = {}
# A crop name the model copied instead of translating. Asked once per process.
_unchanged: set[tuple[str, str, str]] = set()


def recall(source_language: str, target_language: str, text: str) -> str | None:
    return _memory.get((source_language, target_language, text.casefold()))


def remember(
    source_language: str,
    target_language: str,
    text: str,
    translated: str,
) -> None:
    cleaned = translated.strip()
    if cleaned and cleaned.casefold() != text.casefold():
        key = (source_language, target_language, text.casefold())
        _memory[key] = cleaned
        _unchanged.discard(key)


def mark_unchanged(source_language: str, target_language: str, text: str) -> None:
    """The model returned the same words. Do not ask again until the process restarts."""
    _unchanged.add((source_language, target_language, text.casefold()))


def was_unchanged(source_language: str, target_language: str, text: str) -> bool:
    return (source_language, target_language, text.casefold()) in _unchanged


def clear_translation_memory() -> None:
    _memory.clear()
    _unchanged.clear()
