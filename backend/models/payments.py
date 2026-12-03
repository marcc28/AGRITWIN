from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field


class BasketItemCreate(BaseModel):
    productId: UUID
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
