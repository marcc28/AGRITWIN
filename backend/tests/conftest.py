import pytest


@pytest.fixture(autouse=True)
def _clear_translation_memory():
    """Each test starts without translations remembered by an earlier test."""
    from services.translation_memory import clear_translation_memory

    clear_translation_memory()
    yield
    clear_translation_memory()
