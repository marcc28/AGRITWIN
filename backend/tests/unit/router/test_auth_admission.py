from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.v1 import auth


@pytest.fixture
def app(monkeypatch):
    monkeypatch.setenv("APP_HOST", "http://localhost:8000")
    monkeypatch.setenv("FORGET_PASSWORD_URL", "reset-password")
    monkeypatch.setenv("BREVO_API_KEY", "local-test-only")
    monkeypatch.setenv("BREVO_SENDER_EMAIL", "test@example.com")
    from api.v1 import forgot_password

    monkeypatch.setenv("AUTH_RATE_LIMIT", "2/minute")
    monkeypatch.setenv("PASSWORD_RESET_RATE_LIMIT", "2/minute")
    monkeypatch.setattr(
        auth,
        "authenticate_user",
        AsyncMock(return_value=SimpleNamespace(username="dummy", account_type="client")),
    )
    app = FastAPI()
    app.include_router(auth.router)
    app.include_router(forgot_password.router)
    app.dependency_overrides[forgot_password.get_db_session] = lambda: None
    return app


def test_login_blocks_excess_before_password_work_and_preserves_success(app):
    with TestClient(app) as client:
        for _ in range(2):
            response = client.post("/token", data={"username": "dummy", "password": "dummy"})
            assert response.status_code == 200
            assert response.json()["token_type"] == "bearer"
        response = client.post("/token", data={"username": "dummy", "password": "dummy"})
        assert response.status_code == 429
        assert int(response.headers["Retry-After"]) > 0
        assert auth.authenticate_user.await_count == 2


def test_reset_response_does_not_disclose_account_and_limits_email_work(app, monkeypatch):
    from api.v1 import forgot_password

    user_lookup = AsyncMock(side_effect=[None, SimpleNamespace(email="dummy@example.com")])
    monkeypatch.setattr(
        forgot_password, "PasswordService", lambda _: SimpleNamespace(get_user_by_email=user_lookup)
    )
    sender = AsyncMock()
    monkeypatch.setattr(forgot_password, "send_password_reset_email", sender)
    with TestClient(app) as client:
        absent = client.post("/password/forget-password", json={"email": "absent@example.com"})
        present = client.post("/password/forget-password", json={"email": "dummy@example.com"})
        assert absent.status_code == present.status_code == 200
        assert absent.json() == present.json()
        assert sender.await_count == 1
        blocked = client.post("/password/forget-password", json={"email": "dummy@example.com"})
        assert blocked.status_code == 429
        assert sender.await_count == 1
        assert user_lookup.await_count == 2
