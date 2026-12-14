import json
import logging
import re
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from api.v1.auth import get_current_user
from db import AsyncSessionLocal
from models.content_market import ConteMercatRead
from models.promotion import PromotionWrite
from services.content_market_service import ConteMercatService
from services.provider_service import ProviderService
from services.supabase_storage_service import SupabaseService

logger = logging.getLogger(__name__)

LANGUAGE_PATTERN = r"^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$"
LANGUAGE_RE = re.compile(LANGUAGE_PATTERN)


def _normalize_language(language: str) -> str:
    normalized = language.strip().replace("_", "-")
    if len(normalized) > 35 or not LANGUAGE_RE.fullmatch(normalized):
        raise HTTPException(status_code=422, detail="Invalid language tag")
    return normalized.lower()


def _get_translation_service():
    # Keep market endpoints usable when optional AI configuration is absent.
    from services.ai_dependencies import translation_service

    return translation_service


router = APIRouter(
    prefix="/conte_mercat",
    tags=["Conte Mercat"],
)


async def _validate_product_images(images: list[UploadFile]) -> None:
    max_size = 5 * 1024 * 1024
    allowed_types = {"image/jpeg", "image/png", "image/webp"}
    for image in images:
        if image.content_type not in allowed_types:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Les imatges han de ser JPEG, PNG o WebP",
            )

        content = await image.read()
        if len(content) > max_size:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Cada imatge no pot superar els 5 MB",
            )
        await image.seek(0)


async def _remove_product_images(storage: SupabaseService, paths: list[str]) -> None:
    """Remove photos that no product row points to."""
    for path in paths:
        try:
            await storage.delete_product_image(path)
        except Exception:
            # The original error is the one the user must see.
            logger.warning("Could not remove orphan product image %s", path, exc_info=True)


async def _upload_product_images(
    storage: SupabaseService, images: list[UploadFile], product_id: UUID
) -> list[str]:
    """Upload every photo, or none: a failed upload removes the ones already stored."""
    paths = []
    try:
        for image_file in images:
            paths.append(await storage.upload_product_image(file=image_file, product_id=product_id))
    except Exception:
        await _remove_product_images(storage, paths)
        raise
    return paths


# Error codes the app translates into the user's language.
PRODUCT_PHOTO_REQUIRED = "PRODUCT_PHOTO_REQUIRED"
PRODUCT_NOT_FOUND = "PRODUCT_NOT_FOUND"
PRODUCT_NOT_OWNED = "PRODUCT_NOT_OWNED"
PRODUCT_MANAGER_REQUIRED = "PRODUCT_MANAGER_REQUIRED"
PROMOTION_ALREADY_EXISTS = "PROMOTION_ALREADY_EXISTS"
PROMOTION_NOT_FOUND = "PROMOTION_NOT_FOUND"

DESCRIPTION_MAX_LENGTH = 2000


def _optional_text(value: str | None) -> str | None:
    """An optional text left blank is stored as empty (NULL)."""
    if value is None:
        return None
    return value.strip() or None


async def _require_product_manager(provider_service: ProviderService, user) -> None:
    # Only a provider or a client-provider can manage products. A client cannot.
    if not await provider_service.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=PRODUCT_MANAGER_REQUIRED,
        )


async def _get_owned_product(service: "ConteMercatService", conte_mercat_id: UUID, user):
    """Return the product if this user owns it, hidden or not."""
    conte_mercat = await service.get_any_conte_mercat_by_id(conte_mercat_id)
    if conte_mercat is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=PRODUCT_NOT_FOUND,
        )
    if conte_mercat.created_by != user.id:
        # Another provider's product is rejected.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=PRODUCT_NOT_OWNED,
        )
    return conte_mercat


async def get_conte_mercat_service():
    async with AsyncSessionLocal() as session:
        yield ConteMercatService(session=session)


async def get_provider():
    async with AsyncSessionLocal() as session:
        yield ProviderService(session=session)


@router.get("", response_model=list[ConteMercatRead])
async def get_conte_mercat(
    offset: int = 0,
    limit: int = 10,
    language: Annotated[str, Query(min_length=2, max_length=35, pattern=LANGUAGE_PATTERN)] = "ca",
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    # Every account type sees the same products: the ones that are on sale.
    products = await service.list_conte_mercat(
        offset=offset,
        limit=limit,
    )

    return await _translate_products(products, language)


async def _translate_products(products, language: str):
    """Translate market-facing names for this response without changing stored rows."""
    normalized_language = _normalize_language(language)
    if normalized_language.split("-")[0] == "ca" or not products:
        return products

    content = [{"product": item.product} for item in products]
    try:
        translated = await _get_translation_service().translate(
            content, normalized_language, source_language="ca"
        )
        if (
            not isinstance(translated, list)
            or len(translated) != len(products)
            or any(
                not isinstance(item, dict)
                or not isinstance(item.get("product"), str)
                or not item["product"].strip()
                for item in translated
            )
        ):
            raise ValueError("Translation returned an invalid market product list")
    except Exception:
        return products

    localized = []
    for item, translation in zip(products, translated, strict=True):
        result = ConteMercatRead.model_validate(item).model_dump()
        result["product"] = translation["product"]
        localized.append(result)
    return localized


async def _translate_search_term(product: str, language: str) -> str:
    """Convert a localized search term to the Catalan source used in storage."""
    normalized_language = _normalize_language(language)
    if normalized_language.split("-")[0] == "ca":
        return product
    try:
        translated = await _get_translation_service().translate(
            {"query": product}, "ca", source_language=normalized_language
        )
        query = translated.get("query") if isinstance(translated, dict) else None
        return query.strip() if isinstance(query, str) and query.strip() else product
    except Exception:
        return product


@router.get("/count")
async def count_content_market(
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    total = await service.count_content_market()

    return {"total": total}


@router.get("/manager/status")
async def product_manager_status(
    user=Depends(get_current_user),
    service: ProviderService = Depends(get_provider),
):
    return {
        "can_manage_products": await service.is_product_manager(user.id),
    }


@router.get("/search", response_model=list[ConteMercatRead])
async def search_conte_mercat(
    product: Annotated[str, Query(min_length=1, max_length=120)],
    language: Annotated[str, Query(min_length=2, max_length=35, pattern=LANGUAGE_PATTERN)] = "ca",
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    source_query = await _translate_search_term(product, language)

    products = await service.get_conte_mercat_by_product(source_query)

    return await _translate_products(products, language)


@router.get("/mine", response_model=list[ConteMercatRead])
async def get_my_conte_mercat(
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # Only this provider's products, including the withdrawn ones.
    await _require_product_manager(provider_service, user)

    return await service.get_my_conte_mercat(user.id)


@router.get("/mine/{conte_mercat_id}", response_model=ConteMercatRead)
async def get_my_conte_mercat_by_id(
    conte_mercat_id: UUID,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # The edit form also opens a withdrawn product, which the market hides.
    await _require_product_manager(provider_service, user)

    return await _get_owned_product(service, conte_mercat_id, user)


@router.post(
    "/mine/{conte_mercat_id}/promotion",
    response_model=ConteMercatRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_promotion(
    conte_mercat_id: UUID,
    promotion: PromotionWrite,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # Only the owner (a provider or a client-provider) and only one per product.
    await _require_product_manager(provider_service, user)
    product = await _get_owned_product(service, conte_mercat_id, user)

    saved = await service.create_promotion(product, promotion.model_dump())
    if saved is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=PROMOTION_ALREADY_EXISTS)
    return saved


@router.put("/mine/{conte_mercat_id}/promotion", response_model=ConteMercatRead)
async def update_promotion(
    conte_mercat_id: UUID,
    promotion: PromotionWrite,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    await _require_product_manager(provider_service, user)
    product = await _get_owned_product(service, conte_mercat_id, user)

    saved = await service.update_promotion(product, promotion.model_dump())
    if saved is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=PROMOTION_NOT_FOUND)
    return saved


@router.delete("/mine/{conte_mercat_id}/promotion", response_model=ConteMercatRead)
async def delete_promotion(
    conte_mercat_id: UUID,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # The product stays on sale with its normal price.
    await _require_product_manager(provider_service, user)
    product = await _get_owned_product(service, conte_mercat_id, user)

    saved = await service.delete_promotion(product)
    if saved is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=PROMOTION_NOT_FOUND)
    return saved


@router.get(
    "/{conte_mercat_id}",
    response_model=ConteMercatRead,
)
async def get_conte_mercat_by_id(
    conte_mercat_id: UUID,
    language: Annotated[str, Query(min_length=2, max_length=35, pattern=LANGUAGE_PATTERN)] = "ca",
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    conte_mercat = await service.get_conte_mercat_by_id(conte_mercat_id)

    if conte_mercat is None:
        raise HTTPException(
            status_code=404,
            detail="Conte mercat not found",
        )
    translated = await _translate_products([conte_mercat], language)
    return translated[0]


@router.post(
    "",
    response_model=ConteMercatRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_conte_mercat(
    product: Annotated[str, Form(min_length=1, max_length=255)],
    price: Annotated[float, Form(gt=0)],
    price_per_kg: Annotated[float, Form(gt=0)],
    left_units: Annotated[int, Form(ge=0)],
    tecnical_name: Annotated[str | None, Form(max_length=255)] = None,
    description: Annotated[str | None, Form(max_length=DESCRIPTION_MAX_LENGTH)] = None,
    is_hidden: Annotated[bool, Form()] = False,
    images: list[UploadFile] = File(default=[]),
    # Keep accepting the old singular field while clients migrate to `images`.
    image: UploadFile | None = File(None),
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # 1. Only a provider or a client-provider can create a product
    await _require_product_manager(provider_service, user)

    # 2. Required name
    product = product.strip()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El nom del producte és obligatori",
        )

    # 3. Required photo
    images_to_upload = [*images, *([image] if image is not None else [])]
    if not images_to_upload:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=PRODUCT_PHOTO_REQUIRED,
        )
    await _validate_product_images(images_to_upload)

    # 4. Upload the photos first, so a product is never saved without one
    product_id = uuid4()
    storage = SupabaseService()
    try:
        paths = await _upload_product_images(storage, images_to_upload, product_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error en pujar o guardar la imatge del producte",
        ) from exc

    # 5. Save the product with its owner
    try:
        return await service.create_conte_mercat(
            id=product_id,
            product=product,
            tecnical_name=_optional_text(tecnical_name),
            description=_optional_text(description),
            price=price,
            price_per_kg=price_per_kg,
            left_units=left_units,
            is_hidden=is_hidden,
            image_urls=[storage.get_product_image_url(path) for path in paths],
            created_by=user.id,
        )
    except Exception:
        await _remove_product_images(storage, paths)
        raise


@router.patch(
    "/{conte_mercat_id}",
    response_model=ConteMercatRead,
)
async def update_conte_mercat(
    conte_mercat_id: UUID,
    product: str | None = Form(None),
    tecnical_name: str | None = Form(None),
    description: Annotated[str | None, Form(max_length=DESCRIPTION_MAX_LENGTH)] = None,
    price: float | None = Form(None),
    price_per_kg: float | None = Form(None),
    left_units: int | None = Form(None),
    is_hidden: bool | None = Form(None),
    images: list[UploadFile] = File(default=[]),
    keep_image_urls: str | None = Form(None),
    image: UploadFile | None = File(None),
    remove_image: bool = Form(False),
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider),
):
    # 1. Only the owner (a provider or a client-provider) can edit it
    await _require_product_manager(provider_service, user)
    owned_product = await _get_owned_product(service, conte_mercat_id, user)

    # 2. Build the requested changes
    changes = {}

    if product is not None:
        product = product.strip()

        if not product:
            raise HTTPException(
                status_code=422,
                detail="El nom del producte és obligatori",
            )

        changes["product"] = product

    if tecnical_name is not None:
        changes["tecnical_name"] = _optional_text(tecnical_name)

    if description is not None:
        changes["description"] = _optional_text(description)

    if price is not None:
        if price <= 0:
            raise HTTPException(
                status_code=422,
                detail="El preu ha de ser superior a zero",
            )
        changes["price"] = price

    if price_per_kg is not None:
        if price_per_kg <= 0:
            raise HTTPException(
                status_code=422,
                detail="El preu per kg ha de ser superior a zero",
            )
        changes["price_per_kg"] = price_per_kg

    if left_units is not None:
        if left_units < 0:
            raise HTTPException(
                status_code=422,
                detail="Les unitats no poden ser negatives",
            )
        changes["left_units"] = left_units

    if is_hidden is not None:
        changes["is_hidden"] = is_hidden

    images_to_upload = [*images, *([image] if image is not None else [])]
    await _validate_product_images(images_to_upload)

    storage = None
    new_paths: list[str] = []
    if images_to_upload or keep_image_urls is not None or remove_image:
        if keep_image_urls is not None:
            try:
                kept_urls = json.loads(keep_image_urls)
            except json.JSONDecodeError as exc:
                raise HTTPException(
                    status_code=422,
                    detail="La llista d’imatges conservades no és vàlida",
                ) from exc
            if not isinstance(kept_urls, list) or not all(
                isinstance(url, str) for url in kept_urls
            ):
                raise HTTPException(
                    status_code=422,
                    detail="La llista d’imatges conservades no és vàlida",
                )
            existing_urls = owned_product.image_urls or []
            if any(url not in existing_urls for url in kept_urls):
                raise HTTPException(
                    status_code=422,
                    detail="Només pots conservar imatges d’aquest producte",
                )
        elif remove_image:
            kept_urls = []
        elif image is not None and not images:
            # Preserve the old singular-field contract: `image` replaces the
            # previous image, while the new repeated `images` field appends.
            kept_urls = []
        else:
            kept_urls = list(owned_product.image_urls or [])

        # The photo is required: an edit cannot leave the product without one.
        # Without a new photo the current one stays.
        if not kept_urls and not images_to_upload:
            raise HTTPException(
                status_code=422,
                detail=PRODUCT_PHOTO_REQUIRED,
            )

        try:
            storage = SupabaseService()
            new_paths = await _upload_product_images(storage, images_to_upload, conte_mercat_id)
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail="Error en pujar les noves imatges",
            ) from exc

        changes["image_urls"] = [
            *kept_urls,
            *(storage.get_product_image_url(path) for path in new_paths),
        ]

    # 3. Check that something changes
    if not changes:
        raise HTTPException(
            status_code=400,
            detail="No has indicat cap camp per actualitzar",
        )

    # 4. Update only if the product belongs to this owner
    try:
        conte_mercat = await service.update_conte_mercat(
            conte_mercat_id=conte_mercat_id,
            user_id=user.id,
            changes=changes,
        )
    except Exception:
        if storage is not None:
            await _remove_product_images(storage, new_paths)
        raise

    if conte_mercat is None:
        if storage is not None:
            await _remove_product_images(storage, new_paths)
        raise HTTPException(
            status_code=404,
            detail=PRODUCT_NOT_FOUND,
        )

    return conte_mercat


@router.delete("/{conte_mercat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def withdraw_conte_mercat(
    conte_mercat_id: UUID,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    service_provider: ProviderService = Depends(get_provider),
):
    """Withdraw a product: it is hidden from the market and its row is kept."""
    await _require_product_manager(service_provider, user)
    await _get_owned_product(service, conte_mercat_id, user)

    withdrawn = await service.withdraw_my_conte_mercat(conte_mercat_id, user.id)
    if withdrawn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=PRODUCT_NOT_FOUND,
        )
