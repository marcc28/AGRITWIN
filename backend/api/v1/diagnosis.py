from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile

from api.v1.auth import get_current_user
from db import AsyncSessionLocal, User
from models.diagnosis import PlantDiagnosisRead
from services.diagnosis_history_service import DiagnosisHistoryService
from services.plant_diagnosis_service import (
    DEFAULT_LANG,
    MAX_IMAGE_BYTES,
    DiagnosisError,
    FallbackDiagnosisService,
    validate_image,
)
from services.rate_limit import enforce_ai_rate_limit

router = APIRouter(prefix="/diagnosis", tags=["Diagnosis"])

FIELD_NOT_FOUND = "Field not found"


def get_diagnosis_service() -> FallbackDiagnosisService:
    return FallbackDiagnosisService()


async def get_history_service():
    async with AsyncSessionLocal() as session:
        yield DiagnosisHistoryService(session=session)


@router.post(
    "",
    response_model=PlantDiagnosisRead,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def diagnose_plant(
    field_id: int,
    image: UploadFile = File(..., description="Foto JPEG o PNG de la planta (màx. 5 MB)"),
    lang: str = Query(DEFAULT_LANG, min_length=2, max_length=5, pattern=r"^[a-zA-Z_-]+$"),
    current_user: User = Depends(get_current_user),
    service: FallbackDiagnosisService = Depends(get_diagnosis_service),
    history: DiagnosisHistoryService = Depends(get_history_service),
):
    if not await history.owns_field(current_user.id, field_id):
        raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND)
    content = await image.read(MAX_IMAGE_BYTES + 1)
    try:
        content_type = validate_image(content, image.content_type)
        diagnosis = await service.diagnose(content, content_type, lang)
    except DiagnosisError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return await history.save(field_id, diagnosis)


@router.get("", response_model=list[PlantDiagnosisRead])
async def list_diagnoses(
    field_id: int,
    current_user: User = Depends(get_current_user),
    history: DiagnosisHistoryService = Depends(get_history_service),
):
    diagnoses = await history.list_diagnoses(current_user.id, field_id)
    if diagnoses is None:
        raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND)
    return diagnoses
