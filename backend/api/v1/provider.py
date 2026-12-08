from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from db import AsyncSessionLocal
from models.provider import ProviderCreate, ProviderRead
from services.provider_service import ProviderService

router = APIRouter(
    prefix="/providers",
    tags=["Providers"],
)


async def get_provider_service():
    async with AsyncSessionLocal() as session:
        yield ProviderService(session=session)


@router.post(
    "",
    response_model=ProviderRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_provider(
    provider: ProviderCreate,
    service: ProviderService = Depends(get_provider_service),
):
    return await service.create_provider_user(provider)
