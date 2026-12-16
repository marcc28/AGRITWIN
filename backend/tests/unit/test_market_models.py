from datetime import UTC, datetime
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from db.schema import Basket, BasketItem, ConteMercat, ProductManager
from models.basket import BasketItemCreate, BasketItemUpdate, CheckoutRequest
from models.content_market import ConteMercatCreate, ConteMercatRead, ConteMercatUpdate
from models.promotion import offer_price


def test_content_market_create_and_read_models():
    product_id = uuid4()
    created_at = datetime(2026, 12, 3, tzinfo=UTC)
    product = SimpleNamespace(
        id=product_id,
        product="Tomata",
        tecnical_name="Solanum lycopersicum",
        price=Decimal("2.50"),
        price_per_kg=Decimal("2.25"),
        left_units=5,
        is_hidden=False,
        created_at=created_at,
        image_url=None,
    )

    created = ConteMercatCreate(
        product="Tomata", price=Decimal("2.50"), price_per_kg=Decimal("2.25")
    )
    read = ConteMercatRead.model_validate(product)

    assert created.product == "Tomata"
    assert created.left_units == 0
    assert read.id == product_id
    assert read.created_at == created_at
    assert read.price_per_kg == Decimal("2.25")


def test_content_market_update_accepts_patch_fields_and_rejects_bad_values():
    update = ConteMercatUpdate(product="Tomata nova", left_units=0)
    assert update.model_dump(exclude_unset=True) == {
        "product": "Tomata nova",
        "left_units": 0,
    }

    with pytest.raises(ValidationError):
        ConteMercatUpdate(product="")
    with pytest.raises(ValidationError):
        ConteMercatUpdate(price=0)
    with pytest.raises(ValidationError):
        ConteMercatUpdate(left_units=-1)
    with pytest.raises(ValidationError):
        ConteMercatUpdate(unexpected="field")


def test_basket_schemas_require_items_and_valid_quantities():
    product_id = uuid4()
    create = BasketItemCreate(productId=product_id, quantity="1.25")
    update = BasketItemUpdate(quantity="2.50")
    checkout = CheckoutRequest(items=[create])

    assert create.productId == product_id
    assert create.quantity == Decimal("1.25")
    assert update.quantity == Decimal("2.50")
    assert checkout.items == [create]

    with pytest.raises(ValidationError):
        CheckoutRequest(items=[])
    with pytest.raises(ValidationError):
        BasketItemCreate(productId=product_id, quantity="1.001")
    with pytest.raises(ValidationError):
        BasketItemUpdate(quantity=0)


def test_product_manager_and_basket_database_models_have_expected_constraints():
    manager = ProductManager.__table__
    basket = Basket.__table__
    item = BasketItem.__table__

    assert list(manager.primary_key.columns.keys()) == ["user_id"]
    assert next(iter(manager.c.user_id.foreign_keys)).target_fullname == "users.id"
    assert manager.c.created_at.nullable is False

    assert basket.c.user_id.unique is True
    assert next(iter(basket.c.user_id.foreign_keys)).ondelete == "CASCADE"

    unique_pair = next(
        constraint
        for constraint in item.constraints
        if getattr(constraint, "name", None) == "uq_basket_product"
    )
    assert [column.name for column in unique_pair.columns] == ["basket_id", "product_id"]
    assert item.c.quantity.nullable is False
    assert next(iter(item.c.basket_id.foreign_keys)).ondelete == "CASCADE"
    assert ConteMercat.__table__.c.created_by.nullable is True


@pytest.mark.parametrize(
    ("promotion_type", "price", "expected"),
    [
        ("percent_20", "4.99", "3.99"),
        ("percent_50", "4.99", "2.50"),
        ("percent_50", "0.01", "0.01"),
        ("two_for_one", "4.99", "4.99"),
        ("three_for_one", "4.99", "4.99"),
    ],
)
def test_the_offer_price_takes_the_percent_off_and_rounds_to_cents(promotion_type, price, expected):
    assert offer_price(promotion_type, Decimal(price)) == Decimal(expected)


def test_a_product_read_without_its_promotion_loaded_has_none():
    product = SimpleNamespace(
        id=uuid4(),
        product="Tomata",
        tecnical_name=None,
        price=Decimal("2.50"),
        price_per_kg=Decimal("2.25"),
        left_units=5,
        is_hidden=False,
        created_at=datetime(2026, 12, 3, tzinfo=UTC),
        image_url=None,
    )

    assert ConteMercatRead.model_validate(product).promotion is None
