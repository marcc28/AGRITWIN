from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import BasketItem, ConteMercat, ProductManager


class ConteMercatService:
    def __init__(self, session: AsyncSession):
        self._db = session

    def _visibility_filter(self, user_id: UUID | None):
        # Els productes públics sempre són visibles.
        public_products = ConteMercat.is_hidden.is_(False)

        # Els productes ocults només són visibles per qui els ha creat.
        if user_id is None:
            return public_products

        own_hidden_products = and_(
            ConteMercat.is_hidden.is_(True),
            ConteMercat.created_by == user_id,
        )

        return or_(public_products, own_hidden_products)


    async def list_conte_mercat(
        self,
        offset: int = 0,
        limit: int = 10,
        user_id: UUID | None = None,
    ) -> list[ConteMercat]:
        result = await self._db.execute(
            select(ConteMercat)
            .where(self._visibility_filter(user_id))
            .order_by(ConteMercat.id)
            .offset(offset)
            .limit(limit)
        )

        return list(result.scalars().all())

    async def get_conte_mercat_by_id(
        self,
        id: UUID,
        user_id: UUID | None = None,
    ) -> ConteMercat | None:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.id == id,
                self._visibility_filter(user_id),
            )
        )

        return result.scalar_one_or_none()

    async def get_conte_mercat_by_product(
        self,
        product: str,
        user_id: UUID | None = None,
    ) -> list[ConteMercat]:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.product.ilike(f"%{product}%"),
                self._visibility_filter(user_id),
            )
        )

        return list(result.scalars().all())

    async def count_content_market(
        self,
        user_id: UUID | None = None,
    ) -> int:
        result = await self._db.execute(
            select(func.count()).select_from(ConteMercat).where(self._visibility_filter(user_id))
        )

        return result.scalar_one()

    async def create_conte_mercat(
        self,
        product: str,
        tecnical_name: str | None,
        price: float,
        price_per_kg: float | None,
        left_units: int,
        created_by,
        is_hidden: bool = False,
    ):
        conte_mercat = ConteMercat(
            product=product,
            tecnical_name=tecnical_name,
            price=price,
            price_per_kg=price_per_kg,
            left_units=left_units,
            is_hidden=is_hidden,
            created_by=created_by,
        )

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

    async def delete_my_conte_mercat(
        self,
        conte_mercat_id: UUID,
        user_id: UUID,
    ) -> bool:
        result = await self._db.execute(
            select(ConteMercat).where(
                ConteMercat.id == conte_mercat_id,
                ConteMercat.created_by == user_id,
            )
        )
        conte_mercat = result.scalar_one_or_none()

        if conte_mercat is None:
            return False

        await self._db.execute(delete(BasketItem).where(BasketItem.product_id == conte_mercat_id))
        await self._db.delete(conte_mercat)
        await self._db.commit()
        return True
