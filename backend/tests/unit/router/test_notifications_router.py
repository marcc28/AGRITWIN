import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from api.v1.notifications import save_push_token, send_notifications
from models.notifications import PushTokenCreate

USER = SimpleNamespace(id=UUID("b0a70000-0000-4000-a000-00000000000a"))


@pytest.fixture
def service():
    mock = AsyncMock()
    mock.send_weather_alerts.return_value = 2
    mock.send_tasks_today.return_value = 5
    return mock


@pytest.mark.parametrize("token", ["ExponentPushToken[abc-123]", "ExpoPushToken[xyz]"])
async def test_the_phone_token_is_saved_for_the_logged_in_user(service, token):
    response = await save_push_token(PushTokenCreate(token=token), USER, service)

    assert response.status_code == 204
    service.save_token.assert_awaited_once_with(USER.id, token)


@pytest.mark.parametrize("token", ["", "abc", "ExponentPushToken[]", "ExponentPushToken[a"])
def test_a_token_that_is_not_from_expo_is_rejected(token):
    with pytest.raises(ValidationError):
        PushTokenCreate(token=token)


async def test_the_github_action_sends_the_weather_alerts_and_the_tasks(service, monkeypatch):
    monkeypatch.setenv("TASKS_CRON_SECRET", "s3cret")

    result = await send_notifications("s3cret", service)

    assert (result.weather_alerts, result.tasks_today) == (2, 5)


@pytest.mark.parametrize("configured", ["s3cret", ""])
async def test_sending_needs_the_right_secret(service, monkeypatch, configured):
    monkeypatch.setenv("TASKS_CRON_SECRET", configured)

    with pytest.raises(HTTPException) as error:
        await send_notifications("wrong", service)

    assert error.value.status_code == 401
    service.send_weather_alerts.assert_not_awaited()
    service.send_tasks_today.assert_not_awaited()
