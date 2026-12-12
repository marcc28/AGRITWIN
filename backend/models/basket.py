from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class BasketItemCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    productId: UUID = Field(alias="productId")

    quantity: Decimal = Field(
        gt=Decimal("0"),
        max_digits=10,
        decimal_places=2,
    )


class BasketItemUpdate(BaseModel):
    quantity: Decimal = Field(
        gt=Decimal("0"),
        max_digits=10,
        decimal_places=2,
    )


class CheckoutRequest(BaseModel):
    items: list[BasketItemCreate] = Field(min_length=1)
