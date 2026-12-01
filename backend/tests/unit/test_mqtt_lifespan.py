from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from services import mqtt_lifespan as lifespan_module


@pytest.fixture
def mock_service_cls(monkeypatch):
    service_cls = MagicMock()
    service_cls.return_value.is_connected = True
    monkeypatch.setattr(lifespan_module, "MqttBackgroundService", service_cls)
    return service_cls


def make_app():
    app = FastAPI(lifespan=lifespan_module.mqtt_lifespan)
    app.include_router(lifespan_module.health_router)
    return app


def test_lifespan_starts_and_stops_mqtt_when_enabled(monkeypatch, mock_service_cls):
    """With MQTT_ENABLED=true the subscriber starts with the API and stops with it."""
    monkeypatch.setenv("MQTT_ENABLED", "true")
    app = make_app()

    with TestClient(app) as client:
        mock_service_cls.return_value.start.assert_called_once()
        mock_service_cls.return_value.stop.assert_not_called()

        response = client.get("/health/mqtt")
        assert response.status_code == 200
        assert response.json() == {"enabled": True, "connected": True}

    mock_service_cls.return_value.stop.assert_called_once()
    assert app.state.mqtt_service is None


def test_lifespan_skips_mqtt_when_disabled(monkeypatch, mock_service_cls):
    """Without MQTT_ENABLED the API starts without the subscriber (tests, local, Lambda)."""
    monkeypatch.delenv("MQTT_ENABLED", raising=False)

    with TestClient(make_app()) as client:
        response = client.get("/health/mqtt")
        assert response.json() == {"enabled": False, "connected": False}

    mock_service_cls.assert_not_called()


def test_health_without_lifespan():
    """The health route answers even if the lifespan never ran."""
    app = FastAPI()
    app.include_router(lifespan_module.health_router)

    response = TestClient(app).get("/health/mqtt")
    assert response.json() == {"enabled": False, "connected": False}
