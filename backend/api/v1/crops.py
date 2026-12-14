from fastapi import APIRouter, Depends, HTTPException, Query

from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from models.crops import CropCreate, CropRead, CropUpdate, FaoCropSuggestion
from services.crops_service import CropService
from services.fao_crop_catalog import fao_crop_catalog

router = APIRouter(
    prefix="/crops",
    tags=["Crops"],
    dependencies=[Depends(get_current_user)],
)


async def get_crop_service():
    async with AsyncSessionLocal() as session:
        yield CropService(session=session)


@router.get("", response_model=list[CropRead])
async def get_crops(
    offset: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    name: str | None = Query(None, min_length=1),
    service: CropService = Depends(get_crop_service),
):
    return await service.list_crops(
        offset=offset,
        limit=limit,
        name=name,
    )

@router.get("/count")
async def count_crops(
    service: CropService = Depends(get_crop_service),
):
    return {"total": await service.count_crops()}


@router.get("/search", response_model=list[CropRead])
async def search_crops(
    name: str,
    service: CropService = Depends(get_crop_service),
):
    return await service.search_crops(name)


@router.get("/suggest", response_model=list[FaoCropSuggestion])
async def suggest_crops(
    q: str = Query(min_length=2, max_length=100),
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
):
    try:
        crops = await fao_crop_catalog.search(
            query=q,
            limit=limit,
            offset=offset,
        )
        if not crops:
            raise HTTPException(
                status_code=404,
                detail=f"No crops found for '{q}'",
            )
        return [
            FaoCropSuggestion(
                fao_id=crop.fao_id,
                name=crop.name,
                scientific_name=crop.scientific_name,
            )
            for crop in crops
        ]
    except ValueError as exc:
        raise HTTPException(503, detail=str(exc)) from exc

@router.get("/{crop_id}", response_model=CropRead)
async def get_crop_by_id(
    crop_id: int,
    service: CropService = Depends(get_crop_service),
):
    crop = await service.get_crop_by_id(crop_id)

    if crop is None:
        raise HTTPException(404, detail="Crop not found")

    return crop


@router.post("", response_model=CropRead, status_code=201)
async def create_crop(
    data: CropCreate,
    service: CropService = Depends(get_crop_service),
):
    try:
        return await service.resolve_fao_crop(data.fao_id, data.name)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.patch("/{crop_id}", response_model=CropRead)
async def update_crop(
    crop_id: int,
    data: CropUpdate,
    service: CropService = Depends(get_crop_service),
):
    try:
        crop = await service.update_crop(
            crop_id,
            data.model_dump(exclude_unset=True),
        )
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc

    if crop is None:
        raise HTTPException(404, detail="Crop not found")

    return crop


@router.delete("/{crop_id}", status_code=204)
async def delete_crop(
    crop_id: int,
    service: CropService = Depends(get_crop_service),
):
    try:
        deleted = await service.delete_crop(crop_id)
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc

    if not deleted:
        raise HTTPException(404, detail="Crop not found")

    return None
