from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
import stripe
from fastapi import HTTPException

from models.basket import BasketItemCreate, BasketItemUpdate
from services.payment_service import PaymentService


@pytest.fixture
def product():
    return SimpleNamespace(
        id=uuid4(),
        product="Tomata",
        price=Decimal("12.34"),
        price_per_kg=Decimal("12.34"),
        is_hidden=False,
        left_units=10,
    )


@pytest.fixture
def session():
    mock = AsyncMock()
    mock.commit = AsyncMock()
    mock.rollback = AsyncMock()
    return mock


@pytest.fixture
def market_service(product):
    service = AsyncMock()
    service.get_conte_mercat_by_id.return_value = product
    return service


@pytest.fixture
def payment_service(monkeypatch, session, market_service):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_key")
    monkeypatch.setattr(stripe, "api_key", None)
    return PaymentService(session, market_service)


@pytest.fixture
def stripe_urls(monkeypatch):
    monkeypatch.setenv("STRIPE_SUCCESS_URL", "https://app.test/success")
    monkeypatch.setenv("STRIPE_CANCEL_URL", "https://app.test/cancel")


def test_basket_schemas_validate_ids_and_positive_decimal_quantities():
    product_id = uuid4()
    created = BasketItemCreate(productId=product_id, quantity="2.50")
    updated = BasketItemUpdate(quantity="1.25")

    assert created.productId == product_id
    assert created.quantity == Decimal("2.50")
    assert updated.quantity == Decimal("1.25")

    for model in (BasketItemCreate, BasketItemUpdate):
        for value in (0, -1, "1.001", "not-a-number"):
            data = {"quantity": value}
            if model is BasketItemCreate:
                data["productId"] = product_id
            with pytest.raises(ValueError):
                model(**data)

    with pytest.raises(ValueError):
        BasketItemCreate(productId="not-a-uuid", quantity=1)


@pytest.mark.parametrize(
    ("price", "quantity", "expected"),
    [
        (Decimal("12.34"), Decimal("3"), 3702),
        (Decimal("12.34"), Decimal("2.50"), 3085),
        (Decimal("2.50"), Decimal("1.25"), 313),
    ],
)
def test_total_amount_rounds_to_euro_cents(price, quantity, expected):
    assert PaymentService._get_total_amount(price, quantity) == expected


@pytest.mark.parametrize(
    ("price", "quantity"),
    [
        ("bad", Decimal("1")),
        (Decimal("0"), Decimal("1")),
        (Decimal("-1"), Decimal("1")),
        (Decimal("1"), Decimal("0")),
        (Decimal("1"), Decimal("-1")),
        (Decimal("0.001"), Decimal("1")),
    ],
)
def test_total_amount_rejects_invalid_values(price, quantity):
    with pytest.raises(HTTPException) as error:
        PaymentService._get_total_amount(price, quantity)
    assert error.value.status_code == 400


@pytest.mark.parametrize("value", ["NaN", "Infinity", None])
def test_decimal_conversion_rejects_non_finite_and_non_numeric_values(value):
    with pytest.raises(HTTPException) as error:
        PaymentService._to_decimal(value, "invalid decimal")
    assert error.value.status_code == 400
    assert error.value.detail == "invalid decimal"


def test_minimum_stripe_amount_is_enforced():
    with pytest.raises(HTTPException) as error:
        PaymentService._validate_minimum_amount(49)
    assert error.value.status_code == 400
    assert "0.49 €" in error.value.detail
    PaymentService._validate_minimum_amount(50)


def test_prepare_order_and_metadata_support_multiple_items():
    items, total = PaymentService._prepare_order(
        [
            {"id": "a", "product": "Tomata", "price": "2.50", "quantity": "1.25"},
            {"id": "b", "product": "Patata", "price": "3.00", "quantity": "2"},
        ]
    )

    assert total == 913
    assert [item["amount"] for item in items] == [313, 600]
    assert PaymentService._get_payment_metadata(items) == {"item_count": "2"}
    assert PaymentService._format_quantity(Decimal("2.00")) == "2"
    assert PaymentService._format_quantity(Decimal("1.50")) == "1.5"


@pytest.mark.asyncio
async def test_add_basket_item_upserts_and_commits(payment_service, session, product):
    body = BasketItemCreate(productId=product.id, quantity="1.50")
    item = {"id": uuid4(), "product_id": product.id, "quantity": Decimal("1.50")}
    result = MagicMock()
    result.mappings.return_value.one.return_value = item
    session.execute.return_value = result
    payment_service._get_or_create_basket = AsyncMock(return_value=uuid4())

    assert await payment_service.add_basket_item(uuid4(), body) == item
    session.commit.assert_awaited_once()
    session.rollback.assert_not_awaited()


@pytest.mark.parametrize("missing_or_hidden", [None, True])
@pytest.mark.asyncio
async def test_add_basket_item_rejects_unavailable_product(
    payment_service, market_service, missing_or_hidden
):
    if missing_or_hidden is None:
        market_service.get_conte_mercat_by_id.return_value = None
    else:
        market_service.get_conte_mercat_by_id.return_value.is_hidden = True

    with pytest.raises(HTTPException) as error:
        await payment_service.add_basket_item(
            uuid4(), BasketItemCreate(productId=uuid4(), quantity=1)
        )

    assert error.value.status_code == 404


@pytest.mark.asyncio
async def test_update_basket_item_commits_returned_row(payment_service, session):
    product_id = uuid4()
    body = BasketItemUpdate(quantity="2.25")
    row = {"id": uuid4(), "product_id": product_id, "quantity": body.quantity}
    result = MagicMock()
    result.mappings.return_value.first.return_value = row
    session.execute.return_value = result

    assert await payment_service.update_basket_item(uuid4(), product_id, body) == row
    session.commit.assert_awaited_once()
    session.rollback.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_basket_item_missing_row_rolls_back(payment_service, session):
    result = MagicMock()
    result.mappings.return_value.first.return_value = None
    session.execute.return_value = result

    with pytest.raises(HTTPException) as error:
        await payment_service.update_basket_item(uuid4(), uuid4(), BasketItemUpdate(quantity=1))

    assert error.value.status_code == 404
    session.rollback.assert_awaited_once()
    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_remove_basket_item_commits_and_missing_row_rolls_back(payment_service, session):
    result = MagicMock()
    result.scalar_one_or_none.return_value = uuid4()
    session.execute.return_value = result

    await payment_service.remove_basket_item(uuid4(), uuid4())
    session.commit.assert_awaited_once()

    session.commit.reset_mock()
    result.scalar_one_or_none.return_value = None
    with pytest.raises(HTTPException) as error:
        await payment_service.remove_basket_item(uuid4(), uuid4())
    assert error.value.status_code == 404
    session.rollback.assert_awaited_once()
    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_basket_reads_map_rows_and_count(payment_service, session):
    rows = [{"product_id": uuid4(), "quantity": Decimal("1.5")}]
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows
    result.scalar_one.return_value = 1
    session.execute.return_value = result

    assert await payment_service.get_basket(uuid4()) == {"items": rows}
    assert await payment_service.get_basket_count(uuid4()) == 1


@pytest.mark.asyncio
async def test_checkout_products_combines_duplicate_product_quantities(payment_service, session):
    product_id = uuid4()
    row = {
        "id": product_id,
        "product": "Tomata",
        "price": Decimal("2.50"),
        "left_units": 5,
        "is_hidden": False,
    }
    result = MagicMock()
    result.mappings.return_value.all.return_value = [row]
    session.execute.return_value = result

    products = await payment_service._get_checkout_products(
        [
            BasketItemCreate(productId=product_id, quantity="1.25"),
            BasketItemCreate(productId=product_id, quantity="0.75"),
        ]
    )

    assert len(products) == 1
    assert products[0]["quantity"] == Decimal("2.00")


@pytest.mark.asyncio
async def test_checkout_products_rejects_missing_or_hidden_products(payment_service, session):
    result = MagicMock()
    result.mappings.return_value.all.return_value = []
    session.execute.return_value = result

    with pytest.raises(HTTPException) as error:
        await payment_service._get_checkout_products(
            [BasketItemCreate(productId=uuid4(), quantity=1)]
        )
    assert error.value.status_code == 404

    hidden = {
        "id": uuid4(),
        "product": "Ocult",
        "price": Decimal("2.50"),
        "is_hidden": True,
    }
    result.mappings.return_value.all.return_value = [hidden]
    with pytest.raises(HTTPException) as error:
        await payment_service._get_checkout_products(
            [BasketItemCreate(productId=hidden["id"], quantity=1)]
        )
    assert error.value.status_code == 404


@pytest.mark.asyncio
async def test_basket_checkout_rejects_empty_and_hidden_products(payment_service, session):
    result = MagicMock()
    result.mappings.return_value.all.return_value = []
    session.execute.return_value = result
    with pytest.raises(HTTPException) as error:
        await payment_service._get_products(uuid4())
    assert error.value.status_code == 400
    assert error.value.detail == "La cistella està buida"

    result.mappings.return_value.all.return_value = [{"product": "Patata", "is_hidden": True}]
    with pytest.raises(HTTPException) as error:
        await payment_service._get_products(uuid4())
    assert error.value.status_code == 400
    assert "Patata" in error.value.detail


@pytest.mark.asyncio
async def test_checkout_requires_stripe_key_and_return_urls(
    payment_service, monkeypatch, stripe_urls
):
    payment_service._get_products = AsyncMock(
        return_value=[{"id": uuid4(), "product": "Tomata", "price": "2.50", "quantity": "1"}]
    )
    monkeypatch.setattr(stripe, "api_key", None)
    with pytest.raises(HTTPException) as error:
        await payment_service.create_checkout_session(uuid4())
    assert error.value.status_code == 500
    assert error.value.detail == "Falta STRIPE_SECRET_KEY"

    monkeypatch.setattr(stripe, "api_key", "sk_test_key")
    monkeypatch.delenv("STRIPE_CANCEL_URL")
    with pytest.raises(HTTPException) as error:
        await payment_service.create_checkout_session(uuid4())
    assert error.value.status_code == 500
    assert error.value.detail == "Falten les URLs de retorn de Stripe"


@pytest.mark.asyncio
async def test_checkout_rejects_a_stripe_session_without_url(
    payment_service, monkeypatch, stripe_urls
):
    payment_service._get_products = AsyncMock(
        return_value=[{"id": uuid4(), "product": "Tomata", "price": "2.50", "quantity": "1"}]
    )
    monkeypatch.setattr(
        stripe.checkout.Session, "create", lambda **kwargs: SimpleNamespace(url=None)
    )

    with pytest.raises(HTTPException) as error:
        await payment_service.create_checkout_session(uuid4())
    assert error.value.status_code == 502
    assert error.value.detail == "Stripe no ha retornat cap URL"


@pytest.mark.asyncio
async def test_payment_sheet_uses_basket_total_and_user_metadata(payment_service, monkeypatch):
    user_id = uuid4()
    products = [{"id": uuid4(), "product": "Tomata", "price": "2.50", "quantity": "2"}]
    payment_service._get_products = AsyncMock(return_value=products)
    monkeypatch.setattr(stripe.Customer, "create", lambda **kwargs: SimpleNamespace(id="cus_1"))
    monkeypatch.setattr(
        stripe.EphemeralKey, "create", lambda **kwargs: SimpleNamespace(secret="ek_1")
    )
    intent_calls = {}

    def create_intent(**kwargs):
        intent_calls.update(kwargs)
        return SimpleNamespace(client_secret="pi_secret")

    monkeypatch.setattr(stripe.PaymentIntent, "create", create_intent)

    result = await payment_service.create_payment_sheet(user_id)

    assert result == {
        "paymentIntent": "pi_secret",
        "ephemeralKey": "ek_1",
        "customer": "cus_1",
        "amount": 500,
        "currency": "eur",
    }
    assert intent_calls["metadata"] == {
        "user_id": str(user_id),
        "item_count": "1",
    }


@pytest.mark.asyncio
async def test_checkout_session_passes_multiple_lines_and_basket_metadata(
    payment_service, monkeypatch, stripe_urls
):
    user_id = uuid4()
    products = [
        {"id": uuid4(), "product": "Tomata", "price": "2.50", "quantity": "1.5"},
        {"id": uuid4(), "product": "Patata", "price": "3.00", "quantity": "2"},
    ]
    payment_service._get_products = AsyncMock(return_value=products)
    created = {}

    def create_session(**kwargs):
        created.update(kwargs)
        return SimpleNamespace(url="https://stripe.test/session")

    monkeypatch.setattr(stripe.checkout.Session, "create", create_session)
    result = await payment_service.create_checkout_session(user_id, clear_basket_on_success=True)

    assert result == {
        "url": "https://stripe.test/session",
        "amount": 975,
        "currency": "eur",
    }
    assert len(created["line_items"]) == 2
    assert created["metadata"] == {
        "item_count": "2",
        "user_id": str(user_id),
        "payment_flow": "basket_checkout",
    }
    assert created["payment_intent_data"]["metadata"] == created["metadata"]


@pytest.mark.asyncio
async def test_product_manager_and_clear_basket_use_user_scoped_queries(payment_service, session):
    result = MagicMock()
    result.scalar.return_value = True
    session.execute.return_value = result

    assert await payment_service.can_manage_products(uuid4()) is True
    await payment_service.clear_basket(uuid4())
    session.commit.assert_awaited_once()


def test_product_manager_model_and_basket_tables_are_registered():
    from db.schema import Base, Basket, BasketItem, ProductManager

    assert ProductManager.__tablename__ == "product_managers"
    assert Basket.__tablename__ == "baskets"
    assert BasketItem.__tablename__ == "basket_items"
    assert {"product_managers", "baskets", "basket_items"}.issubset(Base.metadata.tables)


# The active promotion of a product (#367): a percent offer changes the price
# that is charged; 2 for 1 and 3 for 1 keep it.


def _rows(session, rows):
    result = MagicMock()
    result.mappings.return_value.all.return_value = rows
    session.execute.return_value = result


@pytest.mark.asyncio
async def test_the_basket_shows_the_offer_price_of_an_active_percent_promotion(
    payment_service, session
):
    _rows(
        session,
        [
            {"product": "Tomata", "price_per_kg": Decimal("5.20"), "promotion_type": "percent_20"},
            {"product": "Enciam", "price_per_kg": Decimal("2.40"), "promotion_type": "two_for_one"},
            {"product": "Patata", "price_per_kg": Decimal("3.00"), "promotion_type": None},
        ],
    )

    items = (await payment_service.get_basket(uuid4()))["items"]

    assert items[0]["offer_price_per_kg"] == Decimal("4.16")
    assert "offer_price_per_kg" not in items[1]
    assert "offer_price_per_kg" not in items[2]
    assert all("promotion_type" not in item for item in items)
    # Only an offer inside its dates is joined: the query gets the day.
    assert "today" in session.execute.call_args.args[1]


@pytest.mark.asyncio
async def test_buying_a_product_charges_its_percent_offer(payment_service, session):
    product_id = uuid4()
    _rows(
        session,
        [
            {
                "id": product_id,
                "product": "Tomata",
                "price": Decimal("2.50"),
                "is_hidden": False,
                "promotion_type": "percent_50",
            }
        ],
    )

    products = await payment_service._get_checkout_products(
        [BasketItemCreate(productId=product_id, quantity="2")]
    )

    assert products[0]["price"] == Decimal("1.25")
    assert "promotion_type" not in products[0]
    assert payment_service._prepare_order(products)[1] == 250


@pytest.mark.asyncio
async def test_paying_the_basket_charges_the_offer_and_keeps_2_for_1_at_its_price(
    payment_service, session, monkeypatch
):
    _rows(
        session,
        [
            {
                "id": uuid4(),
                "product": "Tomata",
                "price": Decimal("5.20"),
                "is_hidden": False,
                "quantity": Decimal("2"),
                "promotion_type": "percent_20",
            },
            {
                "id": uuid4(),
                "product": "Enciam",
                "price": Decimal("2.40"),
                "is_hidden": False,
                "quantity": Decimal("1"),
                "promotion_type": "two_for_one",
            },
        ],
    )
    monkeypatch.setattr(stripe.Customer, "create", lambda **kwargs: SimpleNamespace(id="cus_1"))
    monkeypatch.setattr(
        stripe.EphemeralKey, "create", lambda **kwargs: SimpleNamespace(secret="ek_1")
    )
    monkeypatch.setattr(
        stripe.PaymentIntent,
        "create",
        lambda **kwargs: SimpleNamespace(client_secret="pi_secret"),
    )

    result = await payment_service.create_payment_sheet(uuid4())

    # 2 kg x 4.16 + 1 kg x 2.40
    assert result["amount"] == 1072
