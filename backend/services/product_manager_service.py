from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import ProductManager


class ProductManagerService:

    def __init__(self, session: AsyncSession):
        self.session = session

    async def is_product_manager(self, user_id) -> bool:
        result = await self.session.execute(
            select(ProductManager.user_id).where(
                ProductManager.user_id == user_id
            )
        )

        return result.scalar_one_or_none() is not None