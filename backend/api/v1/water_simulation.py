from fastapi import APIRouter, Depends, HTTPException, status

from api.v1.auth import get_current_user
from db import AsyncSessionLocal, User
from models.water_simulation import WaterSimulationRequest, WaterSimulationResponse
from services.water_simulation_service import FieldNotFoundError, WaterSimulationService
from services.weather_service import WeatherServiceError

router = APIRouter(prefix="/fields", tags=["Water simulation"])


async def get_water_simulation_service():
    async with AsyncSessionLocal() as session:
        yield WaterSimulationService(session=session)


@router.post(
    "/{field_id}/water-simulation",
    response_model=WaterSimulationResponse,
    responses={
        404: {"description": "Garden not found for this user"},
        502: {"description": "Unexpected weather provider error"},
        503: {"description": "Weather provider unavailable"},
    },
)
async def simulate_water(
    field_id: int,
    request: WaterSimulationRequest | None = None,
    current_user: User = Depends(get_current_user),
    service: WaterSimulationService = Depends(get_water_simulation_service),
) -> WaterSimulationResponse:
    """Day-by-day soil moisture and water stress of each planted zone of the garden.

    Only the user's own garden is accepted. Growth and harvest are not simulated.
    """
    try:
        return await service.simulate(
            user_id=current_user.id,
            field_id=field_id,
            request=request or WaterSimulationRequest(),
        )
    except FieldNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Field not found"
        ) from exc
    except WeatherServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
