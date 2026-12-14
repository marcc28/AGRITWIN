import os
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import uuid4

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.v1.auth import get_current_user
from api.v1.water_simulation import get_water_question_service, router
from models.water_question import WaterQuestionResponse
from services.water_question_service import WaterQuestionService
from services.water_simulation_service import FieldNotFoundError
from services.weather_service import WeatherUnavailableError

USER = SimpleNamespace(id=uuid4())
URL = "/api/v1/fields/3/water-question"


def answer(**kwargs) -> WaterQuestionResponse:
    request = kwargs["request"]
    return WaterQuestionResponse(
        question=request.question,
        language=request.lang,
        intent="unsupported",
        explanation_source="template",
        explanation="I can answer questions about the water of this garden.",
    )


def make_client(service, authenticated=True) -> TestClient:
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    if authenticated:
        app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_water_question_service] = lambda: service
    return TestClient(app)


def make_service(**kwargs):
    return SimpleNamespace(answer=AsyncMock(**kwargs))


def test_answers_the_question_of_the_users_garden():
    service = make_service(side_effect=answer)
    response = make_client(service).post(URL, json={"question": "Who won?", "lang": "en"})

    assert response.status_code == 200
    assert response.json()["intent"] == "unsupported"
    kwargs = service.answer.await_args.kwargs
    assert kwargs["user_id"] == USER.id
    assert kwargs["field_id"] == 3


def test_language_defaults_to_catalan():
    service = make_service(side_effect=answer)
    response = make_client(service).post(URL, json={"question": "Quanta aigua cal?"})
    assert response.json()["language"] == "ca"


def test_garden_of_another_user_is_404():
    service = make_service(side_effect=FieldNotFoundError(3))
    assert make_client(service).post(URL, json={"question": "Quanta aigua?"}).status_code == 404


def test_weather_provider_down_is_503():
    service = make_service(side_effect=WeatherUnavailableError())
    assert make_client(service).post(URL, json={"question": "Quanta aigua?"}).status_code == 503


def test_invalid_question_is_rejected():
    service = make_service()
    client = make_client(service)
    for body in (
        {},
        {"question": "hi"},
        {"question": "x" * 501},
        {"question": "ok?", "lang": "fr"},
    ):
        assert client.post(URL, json=body).status_code == 422
    service.answer.assert_not_called()


def test_requires_login():
    response = make_client(make_service(), authenticated=False).post(
        URL, json={"question": "Quanta aigua?"}
    )
    assert response.status_code == 401


class FakeSessionContext:
    async def __aenter__(self):
        return "session"

    async def __aexit__(self, *_args):
        return False


@pytest.mark.asyncio
async def test_dependency_builds_the_service_on_a_session():
    with patch("api.v1.water_simulation.AsyncSessionLocal", return_value=FakeSessionContext()):
        generator = get_water_question_service()
        service = await generator.__anext__()
        assert isinstance(service, WaterQuestionService)
        assert service._simulation._db == "session"
        await generator.aclose()
