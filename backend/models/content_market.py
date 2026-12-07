from datetime import datetime
from decimal import Decimal
from uuid import UUID as PyUUID

from pydantic import BaseModel, ConfigDict, Field


class ConteMercatCreate(BaseModel):
    product: str
    tecnical_name: str | None = None
    price: Decimal
    price_per_kg: Decimal | None = None
    left_units: int = 0
    image_urls: list[str] = Field(default_factory=list)


class ConteMercatRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: PyUUID
    product: str
    tecnical_name: str | None
    price: Decimal
    price_per_kg: Decimal | None
    left_units: int
    is_hidden: bool
    created_at: datetime
    image_urls: list[str] = Field(default_factory=list)


class ConteMercatUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product: str | None = Field(default=None, min_length=1, max_length=255)
    tecnical_name: str | None = Field(default=None, max_length=255)
    price: float | None = Field(default=None, gt=0)
    price_per_kg: float | None = Field(default=None, gt=0)
    left_units: int | None = Field(default=None, ge=0)
    is_hidden: bool | None = None
    image_urls: list[str] | None = None