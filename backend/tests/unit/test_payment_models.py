from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from models.payments import BasketItemCreate, BasketItemUpdate


def test_basket_item_create_parses_product_id_and_decimal_quantity():
    product_id = uuid4()
    item = BasketItemCreate(productId=str(product_id), quantity="1.25")

    assert item.productId == product_id
    assert item.quantity == Decimal("1.25")


def test_basket_item_update_accepts_positive_two_decimal_quantity():
    assert BasketItemUpdate(quantity="0.01").quantity == Decimal("0.01")


@pytest.mark.parametrize("quantity", ["0", "-1", "1.001", "123456789.00"])
def test_basket_quantities_reject_invalid_values(quantity):
    with pytest.raises(ValidationError):
        BasketItemUpdate(quantity=quantity)


def test_basket_item_create_rejects_an_invalid_product_id():
    with pytest.raises(ValidationError):
        BasketItemCreate(productId="not-a-uuid", quantity="1")
