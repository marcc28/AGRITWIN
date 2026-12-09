import uuid
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.v1.auth import get_current_user
from api.v1.user import (
    get_user_profile_service,
    get_user_service,
    router,
)
from db.schema import User


@pytest.fixture
def mock_service():
    return AsyncMock()


@pytest.fixture
def mock_profile_service():
    return AsyncMock()


@pytest.fixture
def client(mock_service, mock_profile_service):
    app = FastAPI()
    app.include_router(router)

    async def override_get_user_service():
        yield mock_service

    async def override_get_user_profile_service():
        yield mock_profile_service

    app.dependency_overrides[get_user_service] = override_get_user_service
    app.dependency_overrides[get_user_profile_service] = override_get_user_profile_service

    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_get_users_requires_login(client, mock_service):
    response = client.get("/users")

    assert response.status_code == 401
    mock_service.list_users.assert_not_awaited()


def test_get_user_profiles_requires_login(client, mock_profile_service):
    response = client.get("/user_profile")

    assert response.status_code == 401
    mock_profile_service.list_users_profile.assert_not_awaited()


def test_get_user_requires_login(client, mock_service):
    response = client.get(f"/users/{uuid.uuid4()}")

    assert response.status_code == 401
    mock_service.get_user.assert_not_awaited()


def test_get_user_profile_requires_login(client, mock_profile_service):
    response = client.get(f"/user_profile/{uuid.uuid4()}")

    assert response.status_code == 401
    mock_profile_service.get_user_profile.assert_not_awaited()


def test_update_user_requires_login(client, mock_service):
    response = client.put(
        f"/users/{uuid.uuid4()}",
        json={
            "username": "new_username",
            "email": "new@example.com",
            "password": "NewPassword123!",
            "password_conf": "NewPassword123!",
            "privacy_terms_accepted": True,
            "security_terms_accepted": True,
        },
    )

    assert response.status_code == 401
    mock_service.update_user.assert_not_awaited()


def test_create_user_success(client, mock_service):
    user_id = uuid.uuid4()

    mock_service.create_user.return_value = {
        "id": user_id,
        "username": "john",
        "email": "john@example.com",
    }

    payload = {
        "username": "john",
        "email": "john@example.com",
        "password": "Password123!",
        "password_conf": "Password123!",
        "privacy_terms_accepted": True,
        "security_terms_accepted": True,
    }

    response = client.post("/users", json=payload)

    assert response.status_code == 200
    assert response.json()["username"] == "john"
    assert response.json()["email"] == "john@example.com"

    mock_service.create_user.assert_awaited_once_with(
        "john",
        "john@example.com",
        "Password123!",
        True,
        True,
    )


def test_create_user_privacy_terms_not_accepted(client, mock_service):
    payload = {
        "username": "john",
        "email": "john@example.com",
        "password": "Password123!",
        "password_conf": "Password123!",
        "privacy_terms_accepted": False,
        "security_terms_accepted": True,
    }

    response = client.post("/users", json=payload)

    assert response.status_code == 400
    assert response.json()["detail"] == "Privacy terms must be accepted"

    mock_service.create_user.assert_not_awaited()


def test_create_user_security_terms_not_accepted(client, mock_service):
    payload = {
        "username": "john",
        "email": "john@example.com",
        "password": "Password123!",
        "password_conf": "Password123!",
        "privacy_terms_accepted": True,
        "security_terms_accepted": False,
    }

    response = client.post("/users", json=payload)

    assert response.status_code == 400
    assert response.json()["detail"] == "Security terms must be accepted"

    mock_service.create_user.assert_not_awaited()


def test_create_user_passwords_do_not_match(client, mock_service):
    payload = {
        "username": "john",
        "email": "john@example.com",
        "password": "Password123!",
        "password_conf": "DifferentPassword123!",
        "privacy_terms_accepted": True,
        "security_terms_accepted": True,
    }

    response = client.post("/users", json=payload)

    assert response.status_code == 400
    assert response.json()["detail"] == "Passwords do not match"

    mock_service.create_user.assert_not_awaited()


PROFILE = {
    "name": "john",
    "language": "ca",
    "units": "metric",
    "notifications_enabled": True,
    "weather_alerts_enabled": True,
    "irrigation_alerts_enabled": True,
    "theme": "system",
}

UPDATE_PAYLOAD = {
    "username": "new_username",
    "email": "new@example.com",
    "password": "NewPassword123!",
    "password_conf": "NewPassword123!",
    "privacy_terms_accepted": True,
    "security_terms_accepted": True,
}


@pytest.fixture
def owner():
    return User(
        id=uuid.uuid4(),
        username="ainhoa",
        email="ainhoa@test.com",
        password_hash="hash",
    )


@pytest.fixture
def authed_client(mock_service, mock_profile_service, owner):
    app = FastAPI()
    app.include_router(router)

    async def override_get_user_service():
        yield mock_service

    async def override_get_user_profile_service():
        yield mock_profile_service

    async def override_user():
        return owner

    app.dependency_overrides[get_user_service] = override_get_user_service
    app.dependency_overrides[get_user_profile_service] = override_get_user_profile_service
    app.dependency_overrides[get_current_user] = override_user

    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_logged_in_user_cannot_list_users(authed_client, mock_service):
    response = authed_client.get("/users")

    assert response.status_code == 403
    mock_service.list_users.assert_not_awaited()


def test_logged_in_user_cannot_list_profiles(authed_client, mock_profile_service):
    response = authed_client.get("/user_profile")

    assert response.status_code == 403
    mock_profile_service.list_users_profile.assert_not_awaited()


def test_get_user_success(authed_client, mock_service, owner):
    mock_service.get_user.return_value = {
        "id": owner.id,
        "username": "ainhoa",
        "email": "ainhoa@test.com",
    }

    response = authed_client.get(f"/users/{owner.id}")

    assert response.status_code == 200
    assert response.json()["username"] == "ainhoa"
    mock_service.get_user.assert_awaited_once_with(owner.id)


def test_get_user_rejects_another_id(authed_client, mock_service):
    response = authed_client.get(f"/users/{uuid.uuid4()}")

    assert response.status_code == 403
    mock_service.get_user.assert_not_awaited()


def test_get_user_not_found(authed_client, mock_service, owner):
    mock_service.get_user.return_value = None

    response = authed_client.get(f"/users/{owner.id}")

    assert response.status_code == 404
    assert response.json()["detail"] == "User not found"
    mock_service.get_user.assert_awaited_once_with(owner.id)


def test_get_user_invalid_uuid(authed_client, mock_service):
    response = authed_client.get("/users/not-a-uuid")

    assert response.status_code == 422
    mock_service.get_user.assert_not_awaited()


def test_get_user_profile_success(authed_client, mock_profile_service, owner):
    mock_profile_service.get_user_profile.return_value = {"id": owner.id, **PROFILE}

    response = authed_client.get(f"/user_profile/{owner.id}")

    assert response.status_code == 200
    assert response.json()["id"] == str(owner.id)
    assert response.json()["name"] == "john"
    mock_profile_service.get_user_profile.assert_awaited_once_with(owner.id)


def test_get_user_profile_rejects_another_id(authed_client, mock_profile_service):
    response = authed_client.get(f"/user_profile/{uuid.uuid4()}")

    assert response.status_code == 403
    mock_profile_service.get_user_profile.assert_not_awaited()


def test_get_user_profile_not_found(authed_client, mock_profile_service, owner):
    mock_profile_service.get_user_profile.return_value = None

    response = authed_client.get(f"/user_profile/{owner.id}")

    assert response.status_code == 404
    assert response.json()["detail"] == "User profile not found"
    mock_profile_service.get_user_profile.assert_awaited_once_with(owner.id)


def test_update_user_success(authed_client, mock_service, owner):
    mock_service.update_user.return_value = {
        "id": owner.id,
        "username": "new_username",
        "email": "new@example.com",
    }

    response = authed_client.put(f"/users/{owner.id}", json=UPDATE_PAYLOAD)

    assert response.status_code == 200
    assert response.json()["username"] == "new_username"
    mock_service.update_user.assert_awaited_once_with(
        owner.id,
        "new_username",
        "NewPassword123!",
        "NewPassword123!",
        "new@example.com",
    )


def test_update_user_rejects_another_id(authed_client, mock_service):
    response = authed_client.put(f"/users/{uuid.uuid4()}", json=UPDATE_PAYLOAD)

    assert response.status_code == 403
    mock_service.update_user.assert_not_awaited()


def test_update_user_not_found(authed_client, mock_service, owner):
    mock_service.update_user.return_value = None

    response = authed_client.put(f"/users/{owner.id}", json=UPDATE_PAYLOAD)

    assert response.status_code == 404
    assert response.json()["detail"] == "User not found"


def test_update_user_invalid_uuid(authed_client, mock_service):
    response = authed_client.put("/users/not-a-uuid", json=UPDATE_PAYLOAD)

    assert response.status_code == 422
    mock_service.update_user.assert_not_awaited()
