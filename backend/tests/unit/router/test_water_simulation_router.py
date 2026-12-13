import os
from datetime import datetime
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
from api.v1.water_simulation import get_water_simulation_service, router
from models.water_simulation import WaterSimulationRequest, WaterSimulationResponse
from services.water_simulation_service import FieldNotFoundError
from services.weather_service import WeatherUnavailableError

USER = SimpleNamespace(id=uuid4())


def empty_response(request: WaterSimulationRequest) -> WaterSimulationResponse:
    return WaterSimulationResponse(
        field_id=3,
        field_name="Hort",
        status="no_soil_reading",
        soil_type="loam",
        scenario=request,
        generated_at=datetime(2026, 6, 1, 9, 0),
    )


def make_client(service, authenticated=True) -> TestClient:
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    if authenticated:
        app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[get_water_simulation_service] = lambda: service
    return TestClient(app)


def make_service(**kwargs):
    return SimpleNamespace(simulate=AsyncMock(**kwargs))


def test_returns_the_simulation_of_the_users_garden():
    service = make_service(side_effect=lambda **kw: empty_response(kw["request"]))
    response = make_client(service).post(
        "/api/v1/fields/3/water-simulation", json={"days": 10, "irrigation": "none"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "no_soil_reading"
    assert body["zones"] == []
    assert body["scenario"]["days"] == 10
    kwargs = service.simulate.await_args.kwargs
    assert kwargs["user_id"] == USER.id
    assert kwargs["field_id"] == 3
    assert kwargs["request"].irrigation == "none"


def test_body_is_optional():
    service = make_service(side_effect=lambda **kw: empty_response(kw["request"]))
    response = make_client(service).post("/api/v1/fields/3/water-simulation")
    assert response.status_code == 200
    assert response.json()["scenario"] == {
        "days": 7,
        "irrigation": "auto",
        "amount_mm": 0.0,
        "every_days": 1,
        "ignore_rain": False,
    }


def test_garden_of_another_user_is_404():
    service = make_service(side_effect=FieldNotFoundError(3))
    response = make_client(service).post("/api/v1/fields/3/water-simulation")
    assert response.status_code == 404


def test_weather_provider_down_is_503():
    service = make_service(side_effect=WeatherUnavailableError())
    response = make_client(service).post("/api/v1/fields/3/water-simulation")
    assert response.status_code == 503


def test_invalid_scenario_is_rejected():
    service = make_service()
    client = make_client(service)
    for body in ({"days": 17}, {"days": 0}, {"irrigation": "always"}, {"amount_mm": -1}):
        assert client.post("/api/v1/fields/3/water-simulation", json=body).status_code == 422
    service.simulate.assert_not_called()


def test_requires_login():
    response = make_client(make_service(), authenticated=False).post(
        "/api/v1/fields/3/water-simulation"
    )
    assert response.status_code == 401


class FakeSessionContext:
    async def __aenter__(self):
        return "session"

    async def __aexit__(self, *_args):
        return False


@pytest.mark.asyncio
async def test_dependency_opens_a_session_for_the_service():
    with patch("api.v1.water_simulation.AsyncSessionLocal", return_value=FakeSessionContext()):
        generator = get_water_simulation_service()
        service = await generator.__anext__()
        assert service._db == "session"
        await generator.aclose()
