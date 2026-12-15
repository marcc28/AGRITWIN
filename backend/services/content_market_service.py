from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import ConteMercat, ProductPromotion


class ConteMercatService:
    def __init__(self, session: AsyncSession):
        self._db = session

    @staticmethod
    def _on_sale_filter():
        # The market shows the same list to every account type: a hidden
        # (withdrawn) product is absent, even for the provider who owns it.
        # The owner still sees it on their own products screen.
        return ConteMercat.is_hidden.is_(False)

    async def list_conte_mercat(
        self,
        offset: int = 0,
        limit: int = 10,
    ) -> list[ConteMercat]:
        result = await self._db.execute(
            select(ConteMercat)
            .where(self._on_sale_filter())
            .order_by(ConteMercat.id)
            .offset(offset)
            .limit(limit)
        )

        return list(result.scalars().all())

    async def get_conte_mercat_by_id(
        self,
        id: UUID,
    ) -> ConteMercat | None:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.id == id,
                self._on_sale_filter(),
            )
        )

        return result.scalar_one_or_none()

    async def get_conte_mercat_by_product(
        self,
        product: str,
    ) -> list[ConteMercat]:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.product.ilike(f"%{product}%"),
                self._on_sale_filter(),
            )
        )

        return list(result.scalars().all())

    async def count_content_market(self) -> int:
        result = await self._db.execute(
            select(func.count()).select_from(ConteMercat).where(self._on_sale_filter())
        )

        return result.scalar_one()

    async def get_any_conte_mercat_by_id(self, id: UUID) -> ConteMercat | None:
        """Return a product whether it is hidden or not, to check who owns it."""
        result = await self._db.execute(select(ConteMercat).where(ConteMercat.id == id))
        return result.scalar_one_or_none()

    async def create_conte_mercat(
        self,
        product: str,
        tecnical_name: str | None,
        price: float,
        price_per_kg: float,
        left_units: int,
        created_by,
        is_hidden: bool = False,
        description: str | None = None,
        image_urls: list[str] | None = None,
        id: UUID | None = None,
    ):
        conte_mercat = ConteMercat(
            product=product,
            tecnical_name=tecnical_name,
            description=description,
            price=price,
            price_per_kg=price_per_kg,
            left_units=left_units,
            is_hidden=is_hidden,
            image_urls=image_urls or [],
            created_by=created_by,
        )
        if id is not None:
            # The photos are uploaded first under this id, so the row is
            # only written once every photo is stored.
            conte_mercat.id = id

        self._db.add(conte_mercat)

        await self._db.commit()
        await self._db.refresh(conte_mercat)

        return conte_mercat

    async def update_image_url(
        self,
        conte_mercat_id: UUID,
        image_url: str,
    ):
        conte_mercat = await self.get_conte_mercat_by_id(conte_mercat_id)

        if conte_mercat is None:
            raise HTTPException(
                status_code=404,
                detail="Conte mercat not found",
            )

        conte_mercat.image_urls = [image_url]

        await self._db.commit()
        await self._db.refresh(conte_mercat)

        return conte_mercat

    async def delete_conte_mercat(
        self,
        id: UUID,
    ) -> None:
        conte_mercat = await self.get_conte_mercat_by_id(id)

        if conte_mercat is None:
            raise HTTPException(
                status_code=404,
                detail="Conte mercat not found",
            )

        await self._db.delete(conte_mercat)
        await self._db.commit()

    async def get_my_conte_mercat(
        self,
        user_id: UUID,
    ) -> list[ConteMercat]:
        """Retorna tots els productes creats per aquest usuari."""
        result = await self._db.execute(
            select(ConteMercat)
            .where(ConteMercat.created_by == user_id)
            .order_by(ConteMercat.created_at.desc())
        )

        return list(result.scalars().all())

    async def get_my_conte_mercat_by_id(
        self,
        conte_mercat_id: UUID,
        user_id: UUID,
    ) -> ConteMercat | None:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.id == conte_mercat_id,
                ConteMercat.created_by == user_id,
            )
        )
        return result.scalar_one_or_none()

    async def update_conte_mercat(
        self,
        conte_mercat_id: UUID,
        user_id: UUID,
        changes: dict,
    ) -> ConteMercat | None:
        """
        Actualitza un producte només si pertany al gestor que fa la petició.
        """
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.id == conte_mercat_id,
                ConteMercat.created_by == user_id,
            )
        )

        conte_mercat = result.scalar_one_or_none()

        if conte_mercat is None:
            return None

        for field, value in changes.items():
            setattr(conte_mercat, field, value)

        await self._db.commit()
        await self._db.refresh(conte_mercat)

        return conte_mercat

    async def withdraw_my_conte_mercat(
        self,
        conte_mercat_id: UUID,
        user_id: UUID,
    ) -> ConteMercat | None:
        """
        Withdraw a product of this owner from the market.

        The row is kept and only marked as hidden, so past baskets and
        payments still point to an existing product.
        """
        conte_mercat = await self.get_my_conte_mercat_by_id(conte_mercat_id, user_id)

        if conte_mercat is None:
            return None

        conte_mercat.is_hidden = True

        await self._db.commit()
        await self._db.refresh(conte_mercat)
        return conte_mercat

    async def create_promotion(self, product: ConteMercat, data: dict) -> ConteMercat | None:
        """Save the promotion of a product. Returns None if it already has one."""
        if product.promotion is not None:
            return None
        product.promotion = ProductPromotion(**data)
        try:
            await self._db.commit()
        except IntegrityError:
            # Another request saved a promotion for this product first.
            await self._db.rollback()
            return None
        await self._db.refresh(product, ["promotion"])
        return product

    async def update_promotion(self, product: ConteMercat, data: dict) -> ConteMercat | None:
        """Change the promotion of a product. Returns None if it has none."""
        if product.promotion is None:
            return None
        for field, value in data.items():
            setattr(product.promotion, field, value)
        await self._db.commit()
        await self._db.refresh(product, ["promotion"])
        return product

    async def delete_promotion(self, product: ConteMercat) -> ConteMercat | None:
        """Remove the promotion and keep the product. Returns None if it has none."""
        if product.promotion is None:
            return None
        await self._db.delete(product.promotion)
        await self._db.commit()
        await self._db.refresh(product, ["promotion"])
        return product
