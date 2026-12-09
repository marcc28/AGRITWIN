from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.v1.mqtt_auth import router
from services.mqtt_credentials import (
    acl_allowed,
    backend_login,
    new_mqtt_password,
    password_matches,
)


def test_password_round_trip():
    plain, stored = new_mqtt_password()
    assert plain != stored
    assert password_matches(plain, stored) is True
    assert password_matches("other", stored) is False
    assert password_matches(plain, None) is False


def test_backend_login(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    monkeypatch.setenv("MQTT_PASSWORD", "secret")
    assert backend_login("agritwin-backend", "secret") is True
    assert backend_login("agritwin-backend", "wrong") is False
    assert backend_login("esp32_1", "secret") is False


def test_board_can_publish_only_its_topic(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    assert acl_allowed(username="esp32_1", topic="agritwin/sensors/field_7", acc=2, field_id=7)
    assert not acl_allowed(username="esp32_1", topic="agritwin/sensors/field_8", acc=2, field_id=7)
    assert not acl_allowed(username="esp32_1", topic="agritwin/sensors/field_7", acc=4, field_id=7)
    assert not acl_allowed(
        username="esp32_1", topic="agritwin/sensors/field_7", acc=2, field_id=None
    )


def test_backend_account_can_subscribe(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    assert acl_allowed(
        username="agritwin-backend", topic="agritwin/sensors/#", acc=4, field_id=None
    )
    assert not acl_allowed(username="agritwin-backend", topic="other/topic", acc=4, field_id=None)


def _client():
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    return TestClient(app)


def test_auth_route_accepts_the_backend_account(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    monkeypatch.setenv("MQTT_PASSWORD", "secret")

    response = _client().post(
        "/api/v1/mqtt/auth",
        json={"username": "agritwin-backend", "password": "secret"},
    )

    assert response.status_code == 200


def test_auth_route_rejects_a_wrong_password(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    monkeypatch.setenv("MQTT_PASSWORD", "secret")

    async def no_device(_username, _password):
        return False, None

    monkeypatch.setattr("api.v1.mqtt_auth.device_login", no_device)

    response = _client().post(
        "/api/v1/mqtt/auth",
        json={"username": "esp32_1", "password": "nope"},
    )

    assert response.status_code == 401


def test_acl_route_rejects_another_garden(monkeypatch):
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")

    async def field_7(_username):
        return 7

    monkeypatch.setattr("api.v1.mqtt_auth.field_of", field_7)

    response = _client().post(
        "/api/v1/mqtt/acl",
        json={"username": "esp32_1", "topic": "agritwin/sensors/field_8", "acc": 2},
    )

    assert response.status_code == 401
