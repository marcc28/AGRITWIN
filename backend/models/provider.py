from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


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
    business_name: str | None = Field(default=None, max_length=255)
    description: str | None = None
    phone: str | None = Field(
        default=None,
        min_length=9,
        max_length=9,
        pattern=r"^[0-9]{9}$",
    )
    address: str | None = None


class ProviderRead(BaseModel):
    user_id: UUID
    tax_id: str
    business_name: str | None
    description: str | None
    phone: str | None
    address: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
