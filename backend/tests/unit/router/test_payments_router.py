from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api.v1 import payments
from models.basket import BasketItemCreate, BasketItemUpdate, CheckoutRequest


@pytest.mark.asyncio
async def test_basket_routes_delegate_to_service():
    user = SimpleNamespace(id=uuid4())
    service = AsyncMock()
    service.get_basket.return_value = {"items": []}
    service.get_basket_count.return_value = 0
    service.add_basket_item.return_value = {"id": uuid4()}
    service.update_basket_item.return_value = {"quantity": 2}

    product_id = uuid4()
    create_body = BasketItemCreate(productId=product_id, quantity=1)
    update_body = BasketItemUpdate(quantity=2)

    assert await payments.get_basket(user, service) == {"items": []}
    assert await payments.get_basket_count(user, service) == {"count": 0}
    assert await payments.add_basket_item(create_body, user, service) == {
        "id": service.add_basket_item.return_value["id"]
    }
    assert await payments.update_basket_item(product_id, update_body, user, service) == {
        "quantity": 2
    }
    assert await payments.remove_basket_item(product_id, user, service) == {
        "message": "Producte eliminat de la cistella"
    }
    assert await payments.clear_basket(user, service) == {
        "message": "Cistella buidada correctament"
    }

    service.get_basket.assert_awaited_once_with(user.id)
    service.get_basket_count.assert_awaited_once_with(user.id)
    service.add_basket_item.assert_awaited_once_with(user.id, create_body)
    service.update_basket_item.assert_awaited_once_with(user.id, product_id, update_body)
    service.remove_basket_item.assert_awaited_once_with(user.id, product_id)
    service.clear_basket.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_checkout_routes_use_basket_or_requested_items():
    user = SimpleNamespace(id=uuid4())
    service = AsyncMock()
    service.create_checkout_session.return_value = {"url": "https://stripe.test"}
    requested = CheckoutRequest(
        items=[BasketItemCreate(productId=uuid4(), quantity="1.25")]
    )

    assert await payments.create_checkout_session(requested, user, service) == {
        "url": "https://stripe.test"
    }
    service.create_checkout_session.assert_awaited_once_with(
        user.id, requested.items
    )

    service.create_checkout_session.reset_mock()
    assert await payments.checkout_basket(user, service) == {
        "url": "https://stripe.test"
    }
    service.create_checkout_session.assert_awaited_once_with(
        user_id=user.id,
        requested_items=None,
        clear_basket_on_success=True,
    )


@pytest.mark.asyncio
async def test_payment_sheet_route_uses_authenticated_user():
    user = SimpleNamespace(id=uuid4())
    service = AsyncMock()
    service.create_payment_sheet.return_value = {"paymentIntent": "pi_secret"}

    assert await payments.create_payment_sheet(user, service) == {
        "paymentIntent": "pi_secret"
    }
    service.create_payment_sheet.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_payment_service_dependency_uses_and_closes_database_session(monkeypatch):
    session = object()
    market_service = object()
    payment_service = object()
    events = []

    @asynccontextmanager
    async def session_context():
        events.append("open")
        try:
            yield session
        finally:
            events.append("close")

    monkeypatch.setattr(payments, "AsyncSessionLocal", session_context)
    monkeypatch.setattr(payments, "ConteMercatService", lambda session: market_service)
    monkeypatch.setattr(
        payments,
        "PaymentService",
        lambda *, session, conte_mercat_service: payment_service,
    )

    dependency = payments.get_payment_service()
    assert await anext(dependency) is payment_service
    assert events == ["open"]

    await dependency.aclose()
    assert events == ["open", "close"]
