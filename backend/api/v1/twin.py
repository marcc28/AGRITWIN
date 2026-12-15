from collections.abc import AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException, Path

from api.v1.auth import get_current_user
from db import AsyncSessionLocal, User
from models.twin_forecast import TwinForecastResponse
from services.twin_forecast_service import TwinFieldNotFoundError, TwinForecastService

router = APIRouter(prefix="/fields", tags=["Digital twin"])

MAX_DB_INTEGER = 2_147_483_647


async def get_twin_forecast_service() -> AsyncGenerator[TwinForecastService]:
    async with AsyncSessionLocal() as session:
        yield TwinForecastService(session=session)


@router.get("/{field_id}/twin-forecast", response_model=TwinForecastResponse)
async def get_twin_forecast(
    field_id: int = Path(..., ge=1, le=MAX_DB_INTEGER),
    current_user: User = Depends(get_current_user),
    service: TwinForecastService = Depends(get_twin_forecast_service),
):
    """Today and the next 3 days of every zone: weather, crop and estimated soil moisture."""
    try:
        return await service.get_forecast(field_id, username=current_user.username)
    except TwinFieldNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Field not found") from exc
