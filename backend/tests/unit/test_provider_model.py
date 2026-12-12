import pytest
from pydantic import ValidationError

from models.provider import ProviderCreate

VALID_PROVIDER = {
    "username": "test_provider",
    "email": "provider@example.com",
    "password": "Password123!",
    "password_conf": "Password123!",
    "account_type": "provider",
    "privacy_terms_accepted": True,
    "security_terms_accepted": True,
    "tax_id": "12345678Z",
    "business_name": "Granja Test",
    "phone": "612345678",
    "address": "Carrer Major 1",
    "postal_code": "25001",
    "province": "Lleida",
}


def test_business_name_is_trimmed() -> None:
    provider = ProviderCreate(**{**VALID_PROVIDER, "business_name": "  Granja Test  "})

    assert provider.business_name == "Granja Test"


@pytest.mark.parametrize("business_name", ["", "   ", None])
def test_business_name_is_required(business_name: str | None) -> None:
    with pytest.raises(ValidationError):
        ProviderCreate(**{**VALID_PROVIDER, "business_name": business_name})


def test_business_name_cannot_be_missing() -> None:
    data = {key: value for key, value in VALID_PROVIDER.items() if key != "business_name"}

    with pytest.raises(ValidationError):
        ProviderCreate(**data)


def test_city_is_optional() -> None:
    provider = ProviderCreate(**{**VALID_PROVIDER, "city": "  "})

    assert provider.city is None
