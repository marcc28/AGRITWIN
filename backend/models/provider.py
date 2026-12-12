from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ProviderCreate(BaseModel):
    # Dades de l'usuari
    username: str = Field(min_length=3, max_length=255)
    email: EmailStr
    password: str
    password_conf: str
    account_type: Literal["provider", "client_provider"]
    privacy_terms_accepted: bool
    security_terms_accepted: bool
    tax_id: str = Field(min_length=8, max_length=20)
    business_name: str = Field(min_length=1, max_length=255)
    description: str | None = None
    phone: str = Field(
        min_length=9,
        max_length=14,
        pattern=r"^[0-9]{9,14}$",
    )
    address: str = Field(min_length=1)
    postal_code: str = Field(min_length=1, max_length=10)
    city: str | None = Field(default=None, max_length=100)
    province: str = Field(min_length=1, max_length=100)

    @field_validator(
        "business_name", "phone", "address", "postal_code", "city", "province", mode="before"
    )
    @classmethod
    def normalize_location_fields(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


class ProviderRead(BaseModel):
    user_id: UUID
    tax_id: str
    business_name: str
    description: str | None
    phone: str
    address: str
    postal_code: str
    city: str | None
    province: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
