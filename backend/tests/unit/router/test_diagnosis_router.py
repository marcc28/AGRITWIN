import os
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

from api.v1.auth import get_current_user
from api.v1.diagnosis import get_diagnosis_service, get_history_service, router
from models.diagnosis import PlantDiagnosis, PlantDiagnosisRead
from services import rate_limit
from services.plant_diagnosis_service import DiagnosisNotFoundError, DiagnosisUnavailableError
from services.rate_limit import enforce_ai_rate_limit

USER_ID = uuid4()
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 32
DIAGNOSIS = PlantDiagnosis(name="Míldiu", healthy=False, confidence=0.82, provider="plantnet")
SAVED = PlantDiagnosisRead(
    id=1, field_id=7, created_at=datetime(2026, 11, 30, 10, 0), **DIAGNOSIS.model_dump()
)


@pytest.fixture(autouse=True)
def clear_buckets():
    rate_limit._requests.clear()
    yield
    rate_limit._requests.clear()


@pytest.fixture
def service():
    mock = AsyncMock()
    mock.diagnose.return_value = DIAGNOSIS
    return mock


@pytest.fixture
def history():
    mock = AsyncMock()
    mock.owns_field.return_value = True
    mock.save.return_value = SAVED
    return mock


def make_client(service, history, *, user=True, skip_limit=True) -> TestClient:
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")

    async def override_user():
        return SimpleNamespace(id=USER_ID)

    async def no_limit():
        return None

    if user:
        app.dependency_overrides[get_current_user] = override_user
    if skip_limit:
        app.dependency_overrides[enforce_ai_rate_limit] = no_limit
    app.dependency_overrides[get_diagnosis_service] = lambda: service
    app.dependency_overrides[get_history_service] = lambda: history
    return TestClient(app)


def upload(client, content=JPEG, content_type="image/jpeg"):
    return client.post(
        "/api/v1/diagnosis",
        params={"field_id": 7, "lang": "es"},
        files={"image": ("plant.jpg", content, content_type)},
    )


def history_of(client):
    return client.get("/api/v1/diagnosis", params={"field_id": 7})


def test_diagnosis_returns_the_result(service, history):
    response = upload(make_client(service, history))

    assert response.status_code == 200
    assert response.json() == SAVED.model_dump(mode="json")
    service.diagnose.assert_awaited_once_with(JPEG, "image/jpeg", "es")


def test_diagnosis_requires_auth(service, history):
    response = upload(make_client(service, history, user=False))

    assert response.status_code == 401
    service.diagnose.assert_not_awaited()


def test_diagnosis_rejects_a_file_that_is_not_an_image(service, history):
    response = upload(make_client(service, history), b"not an image")

    assert response.status_code == 415
    service.diagnose.assert_not_awaited()


@pytest.mark.parametrize(
    ("error", "status"),
    [(DiagnosisNotFoundError(), 404), (DiagnosisUnavailableError(), 503)],
)
def test_diagnosis_errors_return_their_status(service, history, error, status):
    service.diagnose.side_effect = error

    response = upload(make_client(service, history))

    assert response.status_code == status
    assert response.json() == {"detail": error.message}


def test_diagnosis_enforces_the_ai_rate_limit(service, history, monkeypatch):
    monkeypatch.setenv("AI_LIMIT_USAGE", "1/minute")
    client = make_client(service, history, skip_limit=False)

    assert upload(client).status_code == 200
    assert upload(client).status_code == 429
    assert service.diagnose.await_count == 1


def test_diagnosis_saves_the_result_in_the_garden(service, history):
    upload(make_client(service, history))

    history.owns_field.assert_awaited_once_with(USER_ID, 7)
    history.save.assert_awaited_once_with(7, DIAGNOSIS)


def test_diagnosis_requires_the_garden(service, history):
    response = make_client(service, history).post(
        "/api/v1/diagnosis",
        files={"image": ("plant.jpg", JPEG, "image/jpeg")},
    )

    assert response.status_code == 422
    service.diagnose.assert_not_awaited()


def test_diagnosis_rejects_the_garden_of_another_user(service, history):
    history.owns_field.return_value = False

    response = upload(make_client(service, history))

    assert response.status_code == 404
    assert response.json() == {"detail": "Field not found"}
    service.diagnose.assert_not_awaited()
    history.save.assert_not_awaited()


def test_a_failed_diagnosis_is_not_saved(service, history):
    service.diagnose.side_effect = DiagnosisUnavailableError()

    upload(make_client(service, history))

    history.save.assert_not_awaited()


def test_history_returns_the_list_of_the_garden(service, history):
    history.list_diagnoses.return_value = [SAVED]

    response = history_of(make_client(service, history))

    assert response.status_code == 200
    assert response.json() == [SAVED.model_dump(mode="json")]
    history.list_diagnoses.assert_awaited_once_with(USER_ID, 7)


def test_history_of_an_empty_garden_is_an_empty_list(service, history):
    history.list_diagnoses.return_value = []

    response = history_of(make_client(service, history))

    assert response.status_code == 200
    assert response.json() == []


def test_history_rejects_the_garden_of_another_user(service, history):
    history.list_diagnoses.return_value = None

    response = history_of(make_client(service, history))

    assert response.status_code == 404
    assert response.json() == {"detail": "Field not found"}


def test_history_requires_auth(service, history):
    response = history_of(make_client(service, history, user=False))

    assert response.status_code == 401
    history.list_diagnoses.assert_not_awaited()
