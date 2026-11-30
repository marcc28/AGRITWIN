
from uuid import UUID

from fastapi import APIRouter, Depends

# Adapta aquest import a la ubicació real de la teva dependència.
from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from models.basket import BasketItemCreate, BasketItemUpdate, CheckoutRequest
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
    )
