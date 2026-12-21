"""Isolate process-local admission state between independent test scenarios."""

import sys

import pytest


@pytest.fixture(autouse=True)
def reset_request_admission_state():
    module = sys.modules.get("services.rate_limit")
    if module is not None:
        module._requests.clear()
        module._expires.clear()
    translations = sys.modules.get("services.translation_memory")
    if translations is not None:
        translations.clear_translation_memory()
    yield
    module = sys.modules.get("services.rate_limit")
    if module is not None:
        module._requests.clear()
        module._expires.clear()
    translations = sys.modules.get("services.translation_memory")
    if translations is not None:
        translations.clear_translation_memory()
