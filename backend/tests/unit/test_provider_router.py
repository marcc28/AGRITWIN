from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.routing import APIRoute

import api.v1.provider as provider_router
from models.provider import ProviderCreate, ProviderRead
from services.provider_service import ProviderService


@pytest.fixture
def provider_data():
    return ProviderCreate(
        username="test_provider",
        email="provider@example.com",
        password="Password123!",
        password_conf="Password123!",
        account_type="provider",
        privacy_terms_accepted=True,
        security_terms_accepted=True,
        tax_id="B12345674",
        business_name="Test Business",
        description="Test description",
        phone="123456789",
        address="Test address",
        postal_code="08001",
        province="Barcelona",
    )


# ---------------------------------------------------------
# CREATE PROVIDER
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_create_provider_success(provider_data):
    expected_provider = MagicMock()

    service = MagicMock()
    service.create_provider_user = AsyncMock(return_value=expected_provider)

    result = await provider_router.create_provider(
        provider=provider_data,
        service=service,
    )

    assert result is expected_provider

    service.create_provider_user.assert_awaited_once_with(provider_data)


@pytest.mark.asyncio
async def test_create_provider_propagates_service_exception(
    provider_data,
):
    service = MagicMock()
    service.create_provider_user = AsyncMock(side_effect=ValueError("Unexpected error"))

    with pytest.raises(ValueError, match="Unexpected error"):
        await provider_router.create_provider(
            provider=provider_data,
            service=service,
        )

    service.create_provider_user.assert_awaited_once_with(provider_data)


@pytest.mark.asyncio
async def test_create_provider_propagates_http_exception(
    provider_data,
):
    from fastapi import HTTPException

    service = MagicMock()
    service.create_provider_user = AsyncMock(
        side_effect=HTTPException(
            status_code=409,
            detail="EMAIL_ALREADY_REGISTERED",
        )
    )

    with pytest.raises(HTTPException) as exc:
        await provider_router.create_provider(
            provider=provider_data,
            service=service,
        )

    assert exc.value.status_code == 409
    assert exc.value.detail == "EMAIL_ALREADY_REGISTERED"


# ---------------------------------------------------------
# DEPENDENCY
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_get_provider_service(monkeypatch):
    fake_session = AsyncMock()
    context_exited = False

    class FakeSessionContext:
        async def __aenter__(self):
            return fake_session

        async def __aexit__(self, exc_type, exc, tb):
            nonlocal context_exited
            context_exited = True
            return False

    monkeypatch.setattr(
        provider_router,
        "AsyncSessionLocal",
        lambda: FakeSessionContext(),
    )

    dependency = provider_router.get_provider_service()

    service = await anext(dependency)

    assert isinstance(service, ProviderService)
    assert service._db is fake_session

    await dependency.aclose()

    assert context_exited is True


# ---------------------------------------------------------
# ROUTE CONFIGURATION
# ---------------------------------------------------------


def test_create_provider_route_configuration():
    route = next(
        route
        for route in provider_router.router.routes
        if isinstance(route, APIRoute) and route.path == "/providers" and "POST" in route.methods
    )

    assert route.status_code == 201
    assert route.response_model == ProviderRead
    assert route.endpoint == provider_router.create_provider
