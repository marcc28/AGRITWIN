import os
from decimal import ROUND_HALF_UP, Decimal, DecimalException
from urllib.parse import urlsplit
from uuid import UUID

import stripe
from fastapi import HTTPException
from sqlalchemy import bindparam, text
from sqlalchemy.ext.asyncio import AsyncSession

from models.basket import BasketItemCreate, BasketItemUpdate
from models.promotion import offer_price
from services.content_market_service import ConteMercatService


def apply_active_offer(row: dict) -> dict:
    """Use the reduced unit price when a percent offer is active today."""
    kind = row.get("promotion_type")
    if not kind:
        return row
    updated = dict(row)
    updated.pop("promotion_type", None)
    for key in ("price", "price_per_kg"):
        if updated.get(key) is not None:
            updated[key] = offer_price(kind, updated[key])
    return updated


def _return_url(value: str | None, fallback: str | None) -> str:
    """A payment return address of this app, or the one configured on the server."""
    if value:
        parts = urlsplit(value.strip())
        location = (parts.path or parts.netloc).rstrip("/")
        if (
            parts.scheme in {"https", "http", "agritwin", "exp"}
            and not parts.username
            and not parts.password
            and location.endswith(("payment-complete", "market/basket"))
        ):
            return value.strip()
    if not fallback:
        raise HTTPException(
            status_code=500,
            detail="Falten les URLs de retorn de Stripe",
        )
    return fallback


class PaymentService:
    def __init__(
        self,
        session: AsyncSession,
        conte_mercat_service: ConteMercatService,
    ):
        self._session = session
        self._conte_mercat_service = conte_mercat_service

        stripe.api_key = os.getenv("STRIPE_SECRET_KEY")

    # ============================================================
    # STRIPE
    # ============================================================

    def _require_stripe_key(self) -> None:
        if not stripe.api_key:
            raise HTTPException(
                status_code=500,
                detail="Falta STRIPE_SECRET_KEY",
            )

    @staticmethod
    def _to_decimal(
        value: object,
        error_message: str,
    ) -> Decimal:
        try:
            result = Decimal(str(value))
        except (DecimalException, TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=400,
                detail=error_message,
            ) from exc

        if not result.is_finite():
            raise HTTPException(
                status_code=400,
                detail=error_message,
            )

        return result

    @classmethod
    def _get_total_amount(
        cls,
        unit_price: object,
        quantity: Decimal,
    ) -> int:
        price = cls._to_decimal(
            unit_price,
            "El preu del producte no és vàlid",
        )

        if price <= 0:
            raise HTTPException(
                status_code=400,
                detail="El preu del producte no és vàlid",
            )

        if not quantity.is_finite() or quantity <= 0:
            raise HTTPException(
                status_code=400,
                detail="La quantitat ha de ser superior a zero",
            )

        total = (price * quantity * Decimal("100")).quantize(
            Decimal("1"),
            rounding=ROUND_HALF_UP,
        )

        total_amount = int(total)

        if total_amount < 1:
            raise HTTPException(
                status_code=400,
                detail="L'import del producte és massa baix",
            )

        return total_amount

    @staticmethod
    def _format_quantity(quantity: Decimal) -> str:
        return format(quantity.normalize(), "f")

    @classmethod
    def _prepare_order(
        cls,
        products: list,
    ) -> tuple[list, int]:

        items = []
        total_amount = 0

        for product in products:
            quantity = Decimal(str(product["quantity"]))

            line_amount = cls._get_total_amount(
                product["price"],
                quantity,
            )

            items.append(
                {
                    "product_id": str(product["id"]),
                    "name": str(product["product"]),
                    "quantity": quantity,
                    "amount": line_amount,
                }
            )

            total_amount += line_amount

        return items, total_amount

    @staticmethod
    def _get_payment_metadata(items: list) -> dict:
        return {
            "item_count": str(len(items)),
        }

    # ============================================================
    # BASKET
    # ============================================================

    async def _get_or_create_basket(
        self,
        user_id: UUID,
    ) -> UUID:

        result = await self._session.execute(
            text("""
                INSERT INTO baskets (user_id)
                VALUES (:user_id)
                ON CONFLICT (user_id)
                DO UPDATE SET user_id = EXCLUDED.user_id
                RETURNING id
            """),
            {"user_id": user_id},
        )

        return result.scalar_one()

    async def add_basket_item(
        self,
        user_id: UUID,
        body: BasketItemCreate,
    ) -> dict:

        product = await self._conte_mercat_service.get_conte_mercat_by_id(body.productId)

        if product is None or product.is_hidden:
            raise HTTPException(
                status_code=404,
                detail="Producte no trobat o no disponible",
            )

        basket_id = await self._get_or_create_basket(user_id)

        try:
            result = await self._session.execute(
                text("""
                    INSERT INTO basket_items (
                        basket_id,
                        product_id,
                        quantity
                    )
                    VALUES (
                        :basket_id,
                        :product_id,
                        :quantity
                    )
                    ON CONFLICT (basket_id, product_id)
                    DO UPDATE SET
                        quantity = basket_items.quantity
                                     + EXCLUDED.quantity
                    RETURNING id, product_id, quantity
                """),
                {
                    "basket_id": basket_id,
                    "product_id": body.productId,
                    "quantity": body.quantity,
                },
            )

            item = dict(result.mappings().one())

            await self._session.commit()

            return item

        except Exception:
            await self._session.rollback()
            raise

    async def update_basket_item(
        self,
        user_id: UUID,
        product_id: UUID,
        body: BasketItemUpdate,
    ) -> dict:

        try:
            result = await self._session.execute(
                text("""
                    UPDATE basket_items bi
                    SET quantity = :quantity
                    FROM baskets b
                    WHERE bi.basket_id = b.id
                      AND b.user_id = :user_id
                      AND bi.product_id = :product_id
                    RETURNING
                        bi.id,
                        bi.product_id,
                        bi.quantity
                """),
                {
                    "user_id": user_id,
                    "product_id": product_id,
                    "quantity": body.quantity,
                },
            )

            item = result.mappings().first()

            if item is None:
                raise HTTPException(
                    status_code=404,
                    detail="Producte no trobat a la cistella",
                )

            await self._session.commit()

            return dict(item)

        except Exception:
            await self._session.rollback()
            raise

    async def remove_basket_item(
        self,
        user_id: UUID,
        product_id: UUID,
    ) -> None:

        try:
            result = await self._session.execute(
                text("""
                    DELETE FROM basket_items bi
                    USING baskets b
                    WHERE bi.basket_id = b.id
                      AND b.user_id = :user_id
                      AND bi.product_id = :product_id
                    RETURNING bi.id
                """),
                {
                    "user_id": user_id,
                    "product_id": product_id,
                },
            )

            if result.scalar_one_or_none() is None:
                raise HTTPException(
                    status_code=404,
                    detail="Producte no trobat a la cistella",
                )

            await self._session.commit()

        except Exception:
            await self._session.rollback()
            raise

    async def get_basket(self, user_id: UUID) -> dict:

        result = await self._session.execute(
            text("""
                SELECT
                    bi.id,
                    bi.product_id,
                    bi.quantity,
                    cm.product,
                    cm.tecnical_name,
                    cm.price,
                    cm.price_per_kg,
                    cm.left_units,
                    cm.image_urls,
                    cm.image_urls ->> 0 AS image_url,
                    pp.type AS promotion_type
                FROM baskets b
                JOIN basket_items bi
                    ON bi.basket_id = b.id
                JOIN conte_mercat cm
                    ON cm.id = bi.product_id
                LEFT JOIN product_promotions pp
                    ON pp.product_id = cm.id
                   AND pp.starts_on <= CURRENT_DATE
                   AND pp.ends_on >= CURRENT_DATE
                WHERE b.user_id = :user_id
                  AND cm.is_hidden = FALSE
                ORDER BY cm.created_at DESC
            """),
            {"user_id": user_id},
        )

        items = [apply_active_offer(dict(row)) for row in result.mappings().all()]

        return {"items": items}

    async def get_basket_count(self, user_id: UUID) -> int:

        result = await self._session.execute(
            text("""
                SELECT COUNT(*)
                FROM baskets b
                JOIN basket_items bi
                    ON bi.basket_id = b.id
                JOIN conte_mercat cm
                    ON cm.id = bi.product_id
                WHERE b.user_id = :user_id
                  AND cm.is_hidden = FALSE
            """),
            {"user_id": user_id},
        )

        return int(result.scalar_one())

    # ============================================================
    # PRODUCTS FOR PAYMENT
    # ============================================================

    async def _get_products(self, user_id: UUID) -> list:

        result = await self._session.execute(
            text("""
                SELECT
                    cm.id,
                    cm.product,
                    COALESCE(cm.price_per_kg, cm.price) AS price,
                    cm.left_units,
                    cm.is_hidden,
                    bi.quantity,
                    pp.type AS promotion_type
                FROM baskets b
                JOIN basket_items bi
                    ON bi.basket_id = b.id
                JOIN conte_mercat cm
                    ON cm.id = bi.product_id
                LEFT JOIN product_promotions pp
                    ON pp.product_id = cm.id
                   AND pp.starts_on <= CURRENT_DATE
                   AND pp.ends_on >= CURRENT_DATE
                WHERE b.user_id = :user_id
                ORDER BY cm.created_at DESC
            """),
            {"user_id": user_id},
        )

        products = [apply_active_offer(dict(row)) for row in result.mappings().all()]

        if not products:
            raise HTTPException(
                status_code=400,
                detail="La cistella està buida",
            )

        for product in products:
            if product["is_hidden"]:
                raise HTTPException(
                    status_code=400,
                    detail=(f"El producte {product['product']} ja no està disponible"),
                )

        return products

    async def _get_checkout_products(
        self,
        requested_items: list[BasketItemCreate],
    ) -> list:
        quantities: dict[UUID, Decimal] = {}
        for item in requested_items:
            quantities[item.productId] = (
                quantities.get(item.productId, Decimal("0")) + item.quantity
            )

        query = text("""
            SELECT
                cm.id,
                cm.product,
                COALESCE(cm.price_per_kg, cm.price) AS price,
                cm.left_units,
                cm.is_hidden,
                pp.type AS promotion_type
            FROM conte_mercat cm
            LEFT JOIN product_promotions pp
                ON pp.product_id = cm.id
               AND pp.starts_on <= CURRENT_DATE
               AND pp.ends_on >= CURRENT_DATE
            WHERE cm.id IN :product_ids
        """).bindparams(bindparam("product_ids", expanding=True))

        result = await self._session.execute(
            query,
            {"product_ids": list(quantities)},
        )
        catalog = {
            row["id"]: apply_active_offer(dict(row)) for row in result.mappings().all()
        }

        products = []
        for product_id, quantity in quantities.items():
            product = catalog.get(product_id)
            if product is None or product["is_hidden"]:
                raise HTTPException(
                    status_code=404,
                    detail="Un dels productes no existeix o ja no està disponible",
                )

            product["quantity"] = quantity
            products.append(product)

        return products

    # ============================================================
    # PAYMENT SHEET
    # ============================================================
    async def create_payment_sheet(self, user_id: UUID) -> dict:
        self._require_stripe_key()

        products = await self._get_products(user_id)
        items, total_amount = self._prepare_order(products)

        self._validate_minimum_amount(total_amount)

        try:
            customer = stripe.Customer.create(metadata={"user_id": str(user_id)})

            ephemeral_key = stripe.EphemeralKey.create(
                customer=customer.id,
                stripe_version="2025-03-31.basil",
            )

            intent = stripe.PaymentIntent.create(
                amount=total_amount,
                currency="eur",
                customer=customer.id,
                automatic_payment_methods={"enabled": True},
                metadata={
                    "user_id": str(user_id),
                    **self._get_payment_metadata(items),
                },
            )

            return {
                "paymentIntent": intent.client_secret,
                "ephemeralKey": ephemeral_key.secret,
                "customer": customer.id,
                "amount": total_amount,
                "currency": "eur",
            }

        except stripe.StripeError as exc:
            raise HTTPException(
                status_code=502,
                detail="Stripe no ha pogut preparar el pagament",
            ) from exc

    # ============================================================
    # CHECKOUT SESSION
    # ============================================================

    async def create_checkout_session(
        self,
        user_id: UUID,
        requested_items: list[BasketItemCreate] | None = None,
        clear_basket_on_success: bool = False,
        success_url: str | None = None,
        cancel_url: str | None = None,
    ) -> dict:

        self._require_stripe_key()

        products = (
            await self._get_checkout_products(requested_items)
            if requested_items is not None
            else await self._get_products(user_id)
        )
        items, total_amount = self._prepare_order(products)

        self._validate_minimum_amount(total_amount)
        success_url = _return_url(success_url, os.getenv("STRIPE_SUCCESS_URL"))
        cancel_url = _return_url(cancel_url, os.getenv("STRIPE_CANCEL_URL"))

        try:
            line_items = []

            for item in items:
                quantity_text = self._format_quantity(item["quantity"])
                line_items.append(
                    {
                        # Stripe Checkout no admet quantitats
                        # decimals en aquest format.
                        "quantity": 1,
                        "price_data": {
                            "currency": "eur",
                            "unit_amount": item["amount"],
                            "product_data": {
                                "name": item["name"],
                                "description": (f"Quantitat: {quantity_text} kg"),
                            },
                        },
                    }
                )

            metadata = self._get_payment_metadata(items)
            metadata["user_id"] = str(user_id)
            if clear_basket_on_success:
                metadata["payment_flow"] = "basket_checkout"

            checkout = stripe.checkout.Session.create(
                mode="payment",
                line_items=line_items,
                success_url=success_url,
                cancel_url=cancel_url,
                metadata=metadata,
                payment_intent_data={
                    "metadata": metadata,
                },
            )

            if not checkout.url:
                raise HTTPException(
                    status_code=502,
                    detail="Stripe no ha retornat cap URL",
                )

            return {
                "url": checkout.url,
                "amount": total_amount,
                "currency": "eur",
            }

        except stripe.StripeError as exc:
            raise HTTPException(
                status_code=502,
                detail="No s'ha pogut crear la sessió de Stripe",
            ) from exc

    # ============================================================
    # PRODUCT MANAGERS
    # ============================================================

    async def can_manage_products(
        self,
        user_id: UUID,
    ) -> bool:

        result = await self._session.execute(
            text("""
                SELECT EXISTS (
                    SELECT 1
                    FROM product_managers
                    WHERE user_id = :user_id
                )
            """),
            {"user_id": user_id},
        )

        return bool(result.scalar())

    @staticmethod
    def _validate_minimum_amount(total_amount: int) -> None:
        # Stripe enforces this minimum on the Checkout total, not each item.
        MINIMUM_AMOUNT_EUR = 50

        if total_amount < MINIMUM_AMOUNT_EUR:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Stripe exigeix un total de comanda d'almenys 0,50 €. "
                    f"El total actual és {total_amount / 100:.2f} €."
                ),
            )

    async def clear_basket(self, user_id: UUID) -> None:
        try:
            await self._session.execute(
                text("""
                    DELETE FROM basket_items bi
                    USING baskets b
                    WHERE bi.basket_id = b.id
                    AND b.user_id = :user_id
                """),
                {"user_id": user_id},
            )

            await self._session.commit()

        except Exception:
            await self._session.rollback()
            raise
