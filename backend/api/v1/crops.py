import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query

from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from models.crops import CropCreate, CropRead, CropUpdate, FaoCropSuggestion
from services.crop_names import localize_fao_crops, localize_stored_crops, requested_language
from services.crops_service import CropService
from services.fao_crop_catalog import fao_crop_catalog, normalize_query
from services.translation_memory import recall, remember

router = APIRouter(
    prefix="/crops",
    tags=["Crops"],
    dependencies=[Depends(get_current_user)],
)

LANGUAGE_PATTERN = r"^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$"
LANGUAGE_RE = re.compile(LANGUAGE_PATTERN)


def _normalize_language(language: str) -> str:
    normalized = language.strip().replace("_", "-")
    if len(normalized) > 35 or not LANGUAGE_RE.fullmatch(normalized):
        raise HTTPException(status_code=422, detail="Invalid language tag")
    return normalized.lower()


def _get_translation_service():
    # Keep crop search usable if optional translation configuration is missing.
    from services.ai_dependencies import translation_service

    return translation_service


async def _translate_fao_query(query: str, language: str) -> str:
    """Translate the user's crop name into Spanish, the FAO catalog language."""
    needle = normalize_query(query)
    if any(
        crop.localized_names and any(needle in normalize_query(alias) for alias in crop.aliases)
        for crop in fao_crop_catalog._crops
    ):
        return query
    normalized_language = _normalize_language(language)
    if normalized_language.split("-")[0] == "es":
        return query

    known = recall(normalized_language, "es", query)
    if known:
        return known

    try:
        translated = await _get_translation_service().translate(
            {"query": query}, "es", source_language=normalized_language
        )
        translated_query = translated.get("query") if isinstance(translated, dict) else None
        if isinstance(translated_query, str) and translated_query.strip():
            remember(normalized_language, "es", query, translated_query)
            return translated_query.strip()
        return query
    except Exception:
        return query


async def get_crop_service():
    async with AsyncSessionLocal() as session:
        yield CropService(session=session)


async def _present_crops(rows, language: str | None):
    """Keep the stored Spanish name unless the app asked for another language."""
    base = requested_language(language)
    if not rows or base in (None, "es"):
        return rows
    models = [CropRead.model_validate(row) for row in rows]
    labels = await localize_stored_crops(
        [(item.fao_id, item.name) for item in models],
        base,
    )
    return [
        item.model_copy(update={"name": label}) for item, label in zip(models, labels, strict=True)
    ]


@router.get("", response_model=list[CropRead])
async def get_crops(
    offset: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    name: str | None = Query(None, min_length=1),
    service: CropService = Depends(get_crop_service),
    language: Annotated[str | None, Header(alias="Accept-Language")] = None,
):
    return await _present_crops(
        await service.list_crops(
            offset=offset,
            limit=limit,
            name=name,
        ),
        language,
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
    language: Annotated[str | None, Header(alias="Accept-Language")] = None,
):
    return await _present_crops(await service.search_crops(name), language)


@router.get("/suggest", response_model=list[FaoCropSuggestion])
async def suggest_crops(
    q: str = Query(default="", max_length=100),
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    language: Annotated[
        str,
        Header(
            alias="Accept-Language",
            min_length=2,
            max_length=35,
            pattern=LANGUAGE_PATTERN,
        ),
    ] = "ca",
):
    try:
        search_query = await _translate_fao_query(q, language) if q.strip() else ""
        crops = await fao_crop_catalog.search(
            query=search_query,
            limit=limit,
            offset=offset,
        )
        if not crops:
            raise HTTPException(
                status_code=404,
                detail=f"No crops found for '{q}'",
            )
        labels = await localize_fao_crops(crops, language)
        return [
            FaoCropSuggestion(
                fao_id=crop.fao_id,
                name=label,
                scientific_name=crop.scientific_name,
            )
            for crop, label in zip(crops, labels, strict=True)
        ]
    except ValueError as exc:
        raise HTTPException(503, detail=str(exc)) from exc


@router.get("/{crop_id}", response_model=CropRead)
async def get_crop_by_id(
    crop_id: int,
    service: CropService = Depends(get_crop_service),
    language: Annotated[str | None, Header(alias="Accept-Language")] = None,
):
    crop = await service.get_crop_by_id(crop_id)

    if crop is None:
        raise HTTPException(404, detail="Crop not found")

    presented = await _present_crops([crop], language)
    return presented[0]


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
