import re
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from api.v1.auth import (
    get_current_user,
    get_optional_current_user,
)
from db import AsyncSessionLocal
from models.content_market import ConteMercatRead
from services.content_market_service import ConteMercatService
from services.provider_service import ProviderService
from services.supabase_storage_service import SupabaseService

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
    user=Depends(get_optional_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    products = await service.list_conte_mercat(
        offset=offset,
        limit=limit,
        user_id=user.id if user else None,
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
    user=Depends(get_optional_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    total = await service.count_content_market(
        user_id=user.id if user else None,
    )

    return {"total": total}


@router.get("/manager/status")
async def product_manager_status(
    user=Depends(get_current_user),
    service: ProviderService= Depends(get_provider),
):
    return {
        "can_manage_products": await service.is_product_manager(user.id),
    }


@router.get("/search", response_model=list[ConteMercatRead])
async def search_conte_mercat(
    product: Annotated[str, Query(min_length=1, max_length=120)],
    language: Annotated[str, Query(min_length=2, max_length=35, pattern=LANGUAGE_PATTERN)] = "ca",
    user=Depends(get_optional_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    source_query = await _translate_search_term(product, language)

    products = await service.get_conte_mercat_by_product(
        source_query,
        user_id=user.id if user else None,
    )

    return await _translate_products(products, language)


@router.get("/mine", response_model=list[ConteMercatRead])
async def get_my_conte_mercat(
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService=Depends(get_provider)
):
    # Només els product managers poden accedir al panell.
    if not await provider_service.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tens permisos per gestionar productes",
        )

    return await service.get_my_conte_mercat(user.id)


@router.get(
    "/{conte_mercat_id}",
    response_model=ConteMercatRead,
)
async def get_conte_mercat_by_id(
    conte_mercat_id: UUID,
    language: Annotated[str, Query(min_length=2, max_length=35, pattern=LANGUAGE_PATTERN)] = "ca",
    user=Depends(get_optional_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    conte_mercat = await service.get_conte_mercat_by_id(
        conte_mercat_id,
        user_id=user.id if user else None,
    )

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
    tecnical_name: Annotated[str | None, Form(max_length=255)] = None,
    price_per_kg: Annotated[float | None, Form(gt=0)] = None,
    left_units: Annotated[int, Form(ge=0)] = 0,
    is_hidden: Annotated[bool, Form()] = False,
    image: UploadFile | None = File(None),
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider)
):
    # 1. Comprovar permisos
    if not await provider_service.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Només els product managers poden crear productes",
        )

    # 2. Validar el nom del producte
    product = product.strip()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El nom del producte és obligatori",
        )

    # 3. Validar el nom tècnic
    if tecnical_name is not None:
        tecnical_name = tecnical_name.strip() or None

    # 4. Validar la imatge
    if image is not None:
        if not image.content_type or not image.content_type.startswith("image/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El fitxer ha de ser una imatge",
            )

        max_size = 5 * 1024 * 1024
        image_content = await image.read()

        if len(image_content) > max_size:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="La imatge no pot superar els 5 MB",
            )

        await image.seek(0)

    # 5. Crear el producte
    conte_mercat = await service.create_conte_mercat(
        product=product,
        tecnical_name=tecnical_name,
        price=price,
        price_per_kg=price_per_kg,
        left_units=left_units,
        is_hidden=is_hidden,
        created_by=user.id,
    )

    # 6. Pujar la imatge a Supabase
    if image is not None:
        storage = SupabaseService()

        try:
            path = await storage.upload_product_image(
                file=image,
                product_id=conte_mercat.id,
            )

            conte_mercat.image_url = storage.get_product_image_url(path)

            await service._db.commit()
            await service._db.refresh(conte_mercat)

        except Exception as exc:
            await service._db.rollback()

            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Error en pujar o guardar la imatge del producte",
            ) from exc

    return conte_mercat


@router.patch(
    "/{conte_mercat_id}",
    response_model=ConteMercatRead,
)
async def update_conte_mercat(
    conte_mercat_id: UUID,
    product: str | None = Form(None),
    tecnical_name: str | None = Form(None),
    price: float | None = Form(None),
    price_per_kg: float | None = Form(None),
    left_units: int | None = Form(None),
    is_hidden: bool | None = Form(None),
    image: UploadFile | None = File(None),
    remove_image: bool = Form(False),
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    provider_service: ProviderService = Depends(get_provider)
):
    # 1. Comprovar permisos
    if not await provider_service.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tens permisos per gestionar productes",
        )

    # 2. Construir els canvis indicats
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
        changes["tecnical_name"] = tecnical_name.strip() or None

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

    # 3. No permetre eliminar i substituir simultàniament
    if image is not None and remove_image:
        raise HTTPException(
            status_code=400,
            detail="No pots substituir i eliminar la imatge alhora",
        )

    # 4. Validar i pujar la imatge nova
    if image is not None:
        if not image.content_type or not image.content_type.startswith("image/"):
            raise HTTPException(
                status_code=400,
                detail="El fitxer ha de ser una imatge",
            )

        image_content = await image.read()
        max_size = 5 * 1024 * 1024

        if len(image_content) > max_size:
            raise HTTPException(
                status_code=413,
                detail="La imatge no pot superar els 5 MB",
            )

        await image.seek(0)

        try:
            storage = SupabaseService()

            path = await storage.upload_product_image(
                file=image,
                product_id=conte_mercat_id,
            )

            new_image_url = storage.get_product_image_url(path)

            changes["image_url"] = new_image_url

        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail="Error en pujar la nova imatge",
            ) from exc

    # 5. Eliminar la imatge actual si s'ha demanat
    elif remove_image:
        changes["image_url"] = None

    # 6. Comprovar que hi ha algun canvi
    if not changes:
        raise HTTPException(
            status_code=400,
            detail="No has indicat cap camp per actualitzar",
        )

    # 7. Actualitzar només si el producte pertany a aquest gestor
    conte_mercat = await service.update_conte_mercat(
        conte_mercat_id=conte_mercat_id,
        user_id=user.id,
        changes=changes,
    )

    if conte_mercat is None:
        raise HTTPException(
            status_code=404,
            detail="Producte no trobat o no tens permisos per modificar-lo",
        )

    return conte_mercat


@router.delete("/{conte_mercat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conte_mercat(
    conte_mercat_id: UUID,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
    service_provider: ProviderService=Depends(get_provider),
):
    if not await service_provider.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tens permisos per gestionar productes",
        )

    deleted = await service.delete_my_conte_mercat(conte_mercat_id, user.id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Producte no trobat o no tens permisos per eliminar-lo",
        )
