from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from db.schema import Provider, User, UserConsent, UserProfile
from models.provider import ProviderCreate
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


@pytest.fixture
def session():
    db = MagicMock()
    db.execute = AsyncMock()
    db.flush = AsyncMock()
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.rollback = AsyncMock()
    return db


@pytest.fixture
def service(session):
    return ProviderService(session)


def mock_result(value=None):
    result = MagicMock()
    result.scalar_one_or_none.return_value = value
    return result


def setup_empty_queries(session):
    session.execute.side_effect = [
        mock_result(),
        mock_result(),
        mock_result(),
    ]


# ---------------------------------------------------------
# VALIDACIONS
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_create_provider_passwords_do_not_match(
    service,
    session,
    provider_data,
):
    provider_data.password_conf = "DifferentPassword123!"

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 400
    assert exc.value.detail == "PASSWORDS_DO_NOT_MATCH"

    session.execute.assert_not_awaited()
    session.add.assert_not_called()
    session.rollback.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_provider_privacy_terms_required(
    service,
    session,
    provider_data,
):
    provider_data.privacy_terms_accepted = False

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 400
    assert exc.value.detail == "PRIVACY_TERMS_REQUIRED"

    session.execute.assert_not_awaited()
    session.rollback.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_provider_security_terms_required(
    service,
    session,
    provider_data,
):
    provider_data.security_terms_accepted = False

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 400
    assert exc.value.detail == "SECURITY_TERMS_REQUIRED"

    session.execute.assert_not_awaited()
    session.rollback.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_provider_invalid_tax_id(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: "Invalid NIF",
    )

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 422
    assert exc.value.detail == "TAX_ID_INVALID"

    session.execute.assert_not_awaited()
    session.rollback.assert_not_awaited()


# ---------------------------------------------------------
# DUPLICATS
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_create_provider_email_already_registered(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    session.execute.return_value = mock_result(User())

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 409
    assert exc.value.detail == "EMAIL_ALREADY_REGISTERED"

    session.execute.assert_awaited_once()
    session.add.assert_not_called()
    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_provider_username_already_registered(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    session.execute.side_effect = [
        mock_result(),
        mock_result(User()),
    ]

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 409
    assert exc.value.detail == "USERNAME_ALREADY_REGISTERED"

    assert session.execute.await_count == 2
    session.add.assert_not_called()
    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_provider_tax_id_already_registered(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    session.execute.side_effect = [
        mock_result(),
        mock_result(),
        mock_result(Provider()),
    ]

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 409
    assert exc.value.detail == "TAX_ID_ALREADY_REGISTERED"

    assert session.execute.await_count == 3
    session.add.assert_not_called()
    session.rollback.assert_awaited_once()


# ---------------------------------------------------------
# CREACIÓ CORRECTA
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_create_provider_success(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    setup_empty_queries(session)

    # Simulem que la base de dades assigna un UUID durant el flush.
    async def fake_flush():
        for call in session.add.call_args_list:
            obj = call.args[0]
            if isinstance(obj, User) and obj.id is None:
                obj.id = uuid4()

    session.flush.side_effect = fake_flush

    provider = await service.create_provider_user(provider_data)

    assert isinstance(provider, Provider)
    assert provider.tax_id == "B12345674"
    assert provider.business_name == "Test Business"
    assert provider.description == "Test description"
    assert provider.phone == "123456789"
    assert provider.address == "Test address"

    added_objects = [call.args[0] for call in session.add.call_args_list]

    assert any(isinstance(obj, User) for obj in added_objects)
    assert any(isinstance(obj, UserProfile) for obj in added_objects)
    assert any(isinstance(obj, UserConsent) for obj in added_objects)
    assert any(isinstance(obj, Provider) for obj in added_objects)

    created_user = next(obj for obj in added_objects if isinstance(obj, User))

    assert created_user.username == provider_data.username
    assert created_user.email == provider_data.email
    assert created_user.account_type == "provider"
    assert created_user.password_hash != provider_data.password

    assert provider.tax_id == "B12345674"
    assert session.execute.await_count == 3
    session.flush.assert_awaited_once()
    session.commit.assert_awaited_once()
    session.refresh.assert_awaited_once_with(provider)
    session.rollback.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_provider_normalizes_tax_id(
    service,
    session,
    provider_data,
    monkeypatch,
):
    provider_data.tax_id = " b 1234-5674 "

    validated_tax_ids = []

    def fake_validate(tax_id):
        validated_tax_ids.append(tax_id)
        return None

    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        fake_validate,
    )

    setup_empty_queries(session)

    async def fake_flush():
        for call in session.add.call_args_list:
            obj = call.args[0]
            if isinstance(obj, User) and obj.id is None:
                obj.id = uuid4()

    session.flush.side_effect = fake_flush

    provider = await service.create_provider_user(provider_data)

    assert validated_tax_ids == ["B12345674"]
    assert provider.tax_id == "B12345674"


# ---------------------------------------------------------
# ERRORS DE BASE DE DADES
# ---------------------------------------------------------


@pytest.mark.asyncio
async def test_create_provider_integrity_error(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    setup_empty_queries(session)

    session.commit.side_effect = IntegrityError(
        "INSERT",
        {},
        Exception("Duplicate value"),
    )

    with pytest.raises(HTTPException) as exc:
        await service.create_provider_user(provider_data)

    assert exc.value.status_code == 409
    assert exc.value.detail == "REGISTRATION_CONFLICT"

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_provider_generic_database_error(
    service,
    session,
    provider_data,
    monkeypatch,
):
    monkeypatch.setattr(
        "services.provider_service.identificar_nif",
        lambda tax_id: None,
    )

    session.execute.side_effect = RuntimeError("Database unavailable")

    with pytest.raises(RuntimeError, match="Database unavailable"):
        await service.create_provider_user(provider_data)

    session.rollback.assert_awaited_once()
    session.commit.assert_not_awaited()


# ---------------------------------------------------------
# IS PRODUCT MANAGER
# ---------------------------------------------------------


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "stored_user_id, expected",
    [
        (uuid4(), True),
        (None, False),
    ],
)
async def test_is_product_manager(
    service,
    session,
    stored_user_id,
    expected,
):
    session.execute.return_value = mock_result(stored_user_id)

    user_id = uuid4()

    result = await service.is_product_manager(user_id)

    assert result is expected

    session.execute.assert_awaited_once()

    statement = session.execute.await_args.args[0]
    sql = str(statement).lower()

    assert "providers" in sql
    assert "users" in sql
    assert "account_type" in sql
    assert user_id in statement.compile().params.values()
