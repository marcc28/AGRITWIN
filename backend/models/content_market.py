from datetime import datetime
from decimal import Decimal
from uuid import UUID as PyUUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import inspect

from models.promotion import PromotionRead, describe_promotion


class ConteMercatCreate(BaseModel):
    product: str
    tecnical_name: str | None = None
    description: str | None = None
    price: Decimal
    price_per_kg: Decimal
    left_units: int = 0


def _loaded_promotion(product):
    """The promotion when it was loaded with the product, without a new query."""
    state = inspect(product, raiseerr=False)
    if state is None or "promotion" in state.unloaded:
        return None
    return product.promotion


class ConteMercatRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: PyUUID
    product: str
    tecnical_name: str | None
    description: str | None = None
    price: Decimal
    price_per_kg: Decimal | None
    left_units: int
    is_hidden: bool
    created_at: datetime
    image_url: str | None = None
    image_urls: list[str] | None = None
    promotion: PromotionRead | None = None

    @model_validator(mode="before")
    @classmethod
    def preserve_legacy_image_field(cls, value):
        if isinstance(value, dict):
            data = value.copy()
        else:
            data = {
                "id": getattr(value, "id", None),
                "product": getattr(value, "product", None),
                "tecnical_name": getattr(value, "tecnical_name", None),
                "description": getattr(value, "description", None),
                "price": getattr(value, "price", None),
                "price_per_kg": getattr(value, "price_per_kg", None),
                "left_units": getattr(value, "left_units", None),
                "is_hidden": getattr(value, "is_hidden", None),
                "created_at": getattr(value, "created_at", None),
                "image_urls": getattr(value, "image_urls", None),
                "promotion": _loaded_promotion(value),
            }
            if data["promotion"] is not None:
                data["promotion"] = describe_promotion(
                    data["promotion"], data["price"], price_per_kg=data["price_per_kg"]
                )

        image_urls = data.get("image_urls") or []
        legacy_image_url = data.get("image_url")
        if not image_urls and legacy_image_url:
            image_urls = [legacy_image_url]
        data["image_urls"] = image_urls
        data["image_url"] = image_urls[0] if image_urls else None
        return data


class ConteMercatUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product: str | None = Field(default=None, min_length=1, max_length=255)
    tecnical_name: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    price: float | None = Field(default=None, gt=0)
    price_per_kg: float | None = Field(default=None, gt=0)
    left_units: int | None = Field(default=None, ge=0)
    is_hidden: bool | None = None
