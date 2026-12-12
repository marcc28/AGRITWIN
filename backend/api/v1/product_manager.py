from fastapi import APIRouter, Depends

from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from services.provider_service import ProviderService

router = APIRouter()


async def get_product_manager_service():
    async with AsyncSessionLocal() as session:
        yield ProviderService(session)


@router.get("/is-product-manager")
async def is_product_manager(
    current_user=Depends(get_current_user),
    service: ProviderService = Depends(get_product_manager_service),
):
    is_manager = await service.is_product_manager(current_user.id)
    return {"is_product_manager": is_manager}
