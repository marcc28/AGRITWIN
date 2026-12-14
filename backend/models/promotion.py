from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator

PromotionType = Literal["two_for_one", "three_for_one", "percent_20", "percent_50"]

# Percent taken off the price. 2 for 1 and 3 for 1 keep the unit price.
PERCENT_OFF = {"percent_20": 20, "percent_50": 50}

# Error code the app translates into the user's language.
PROMOTION_DATES_INVALID = "PROMOTION_DATES_INVALID"


class PromotionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: PromotionType
    starts_on: date
    ends_on: date

    @model_validator(mode="after")
    def ends_on_or_after_start(self):
        if self.ends_on < self.starts_on:
            raise ValueError(PROMOTION_DATES_INVALID)
        return self


class PromotionRead(BaseModel):
    type: PromotionType
    starts_on: date
    ends_on: date
    is_active: bool
    offer_price: Decimal
    offer_price_per_kg: Decimal | None = None


def offer_price(promotion_type: str, price) -> Decimal:
    """The unit price with the offer: a percent off, rounded to cents."""
    price = Decimal(str(price))
    percent = PERCENT_OFF.get(promotion_type)
    if percent is None:
        return price
    reduced = price * (100 - percent) / 100
    return reduced.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def promotion_today() -> date:
    """The day an offer applies: the date in Spain."""
    from services.task_service import madrid_today

    return madrid_today()


def describe_promotion(promotion, price, today: date | None = None, price_per_kg=None) -> dict:
    """The promotion of a product as the app shows it, and if it applies today."""
    if today is None:
        today = promotion_today()
    return {
        "type": promotion.type,
        "starts_on": promotion.starts_on,
        "ends_on": promotion.ends_on,
        "is_active": promotion.starts_on <= today <= promotion.ends_on,
        "offer_price": offer_price(promotion.type, price),
        "offer_price_per_kg": (
            None if price_per_kg is None else offer_price(promotion.type, price_per_kg)
        ),
    }
