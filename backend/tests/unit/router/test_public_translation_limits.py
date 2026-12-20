"""Anonymous catalogue remains public; paid localization has bounded admission."""

from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.v1 import content_market
from services import rate_limit


@pytest.fixture
def catalogue(monkeypatch):
    rate_limit._requests.clear()
    monkeypatch.setenv("PUBLIC_TRANSLATION_RATE_LIMIT", "2/minute")
    monkeypatch.setenv("PUBLIC_TRANSLATION_GLOBAL_RATE_LIMIT", "3/minute")
    service = AsyncMock()
    service.list_conte_mercat.return_value = []
    app = FastAPI()
    app.include_router(content_market.router)
    app.dependency_overrides[content_market.get_conte_mercat_service] = lambda: service
    yield app
    rate_limit._requests.clear()


def test_source_catalogue_stays_anonymous_and_does_not_spend_ai_budget(catalogue):
    with TestClient(catalogue) as client:
        for _ in range(10):
            assert client.get("/conte_mercat?language=ca").status_code == 200
        assert not rate_limit._requests


def test_translated_catalogue_returns_retry_after_when_peer_budget_is_exhausted(catalogue):
    with TestClient(catalogue) as client:
        assert client.get("/conte_mercat?language=en").status_code == 200
        assert client.get("/conte_mercat?language=en-US").status_code == 200
        response = client.get("/conte_mercat?language=fr")
        assert response.status_code == 429
        assert int(response.headers["Retry-After"]) > 0
        assert client.get("/conte_mercat?language=ca").status_code == 200


def test_global_budget_limits_distinct_peers(catalogue):
    for number in range(3):
        with TestClient(catalogue, client=(f"192.0.2.{number + 1}", 1234)) as client:
            assert client.get("/conte_mercat?language=en").status_code == 200
    with TestClient(catalogue, client=("192.0.2.10", 1234)) as client:
        assert client.get("/conte_mercat?language=fr").status_code == 429
