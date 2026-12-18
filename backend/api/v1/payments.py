import os
from uuid import UUID

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request

# Adapta aquest import a la ubicació real de la teva dependència.
from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from models.basket import (
    BasketItemCreate,
    BasketItemUpdate,
    CheckoutRequest,
    CheckoutReturnUrls,
)
from services.content_market_service import ConteMercatService
from services.payment_service import PaymentService

router = APIRouter()


async def get_payment_service():
    async with AsyncSessionLocal() as session:
        market_service = ConteMercatService(session=session)

        yield PaymentService(
            session=session,
            conte_mercat_service=market_service,
        )


# ============================================================
# BASKET
# ============================================================


@router.get("/basket")
async def get_basket(
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return await service.get_basket(user.id)


@router.get("/basket/count")
async def get_basket_count(
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return {"count": await service.get_basket_count(user.id)}


@router.post("/basket/items")
async def add_basket_item(
    body: BasketItemCreate,
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return await service.add_basket_item(user.id, body)


@router.patch("/basket/items/{product_id}")
async def update_basket_item(
    product_id: UUID,
    body: BasketItemUpdate,
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return await service.update_basket_item(
        user.id,
        product_id,
        body,
    )


@router.delete("/basket/items/{product_id}")
async def remove_basket_item(
    product_id: UUID,
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    await service.remove_basket_item(
        user.id,
        product_id,
    )

    return {"message": "Producte eliminat de la cistella"}


# ============================================================
# PAYMENTS
# ============================================================
@router.post("/payment-sheet")
async def create_payment_sheet(
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return await service.create_payment_sheet(user.id)


@router.post("/checkout-session")
async def create_checkout_session(
    body: CheckoutRequest | None = None,
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return await service.create_checkout_session(
        user.id,
        body.items if body else None,
        success_url=body.success_url if body else None,
        cancel_url=body.cancel_url if body else None,
    )


# ============================================================
# PAYMENTS BASKET
# ============================================================
@router.post("/basket/checkout")
async def checkout_basket(
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
    body: CheckoutReturnUrls | None = None,
):
    return await service.create_checkout_session(
        user_id=user.id,
        requested_items=None,
        clear_basket_on_success=True,
        success_url=body.success_url if body else None,
        cancel_url=body.cancel_url if body else None,
    )


@router.post("/stripe/webhook")
async def stripe_webhook(
    request: Request,
    service: PaymentService = Depends(get_payment_service),
):
    payload = await request.body()
    signature = request.headers.get("stripe-signature")
    webhook_secret = os.getenv("STRIPE_WEBHOOK_SECRET")

    if not signature or not webhook_secret:
        raise HTTPException(
            status_code=400,
            detail="Webhook configuration incorrecta",
        )

    try:
        event = stripe.Webhook.construct_event(
            payload,
            signature,
            webhook_secret,
        )
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise HTTPException(
            status_code=400,
            detail="Webhook no vàlid",
        ) from exc

    event_type = event["type"]
    # Stripe returns Session and PaymentIntent resources, not plain dicts.
    # Convert the resource (including nested metadata) before using dict.get().
    payment_object = event["data"]["object"].to_dict()
    user_id = None

    # Només buidem la cistella per compres iniciades a /basket/checkout.
    if event_type in (
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
    ):
        if payment_object.get("payment_status") == "paid":
            metadata = payment_object.get("metadata") or {}

            if metadata.get("payment_flow") == "basket_checkout":
                user_id = metadata.get("user_id")

    if user_id:
        try:
            await service.clear_basket(UUID(str(user_id)))
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="L'identificador d'usuari del pagament no és vàlid",
            ) from exc
    return {"received": True}


@router.delete("/basket")
async def clear_basket(
    user=Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    await service.clear_basket(user.id)

    return {"message": "Cistella buidada correctament"}
