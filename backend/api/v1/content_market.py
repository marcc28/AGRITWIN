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
    service: ConteMercatService = Depends(get_conte_mercat_service),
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
):
    # Només els product managers poden accedir al panell.
    if not await service.is_product_manager(user.id):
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
    images: Annotated[list[UploadFile] | None, File()] = None,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    # 1. Comprovar permisos
    if not await service.is_product_manager(user.id):
        raise HTTPException(
            status_code=403,
            detail="Només els product managers poden crear productes",
        )
    # 2. Validar producte
    product = product.strip()
    if not product:
        raise HTTPException(
            status_code=422,
            detail="El nom del producte és obligatori",
        )

    # 3. Validar nom tècnic
    if tecnical_name is not None:
        tecnical_name = tecnical_name.strip() or None

    # 4. Validar imatges
    max_size = 5 * 1024 * 1024
    max_images = 10
    if images and len(images) > max_images:
        raise HTTPException(
            status_code=422,
            detail=f"No pots pujar més de {max_images} imatges",
        )

    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    for image in images or []:
        if image.content_type not in allowed_types:
            raise HTTPException(
                status_code=415,
                detail=f"Format no permès: {image.filename}",
            )

        content = await image.read()

        if not content:
            raise HTTPException(
                status_code=400,
                detail=f"La imatge {image.filename} està buida",
            )

        if len(content) > max_size:
            raise HTTPException(
                status_code=413,
                detail=f"La imatge {image.filename} supera els 5 MB",
            )

        await image.seek(0)

    # 5. Crear producte
    conte_mercat = await service.create_conte_mercat(
        product=product,
        tecnical_name=tecnical_name,
        price=price,
        price_per_kg=price_per_kg,
        left_units=left_units,
        is_hidden=is_hidden,
        created_by=user.id,
    )

    # 6. Pujar totes les imatges a Supabase
    uploaded_paths = []

    if images:
        storage = SupabaseService()

        try:
            image_urls = []

            for image in images:
                path = await storage.upload_product_image(
                    file=image,
                    product_id=conte_mercat.id,
                )

                uploaded_paths.append(path)

                image_url = storage.get_product_image_url(path)
                image_urls.append(image_url)

            conte_mercat.image_urls = image_urls

            await service._db.commit()
            await service._db.refresh(conte_mercat)

        except Exception as exc:
            await service._db.rollback()
            # Netejar les imatges pujades si falla el procés
            try:
                for path in uploaded_paths:
                    await storage.delete_product_image(path)
            except Exception:
                pass
            raise HTTPException(
                status_code=500,
                detail="Error en pujar o guardar les imatges del producte",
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
    images: Annotated[list[UploadFile] | None, File()] = None,
    remove_images: bool = Form(False),
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    # 1. Comprovar permisos
    if not await service.is_product_manager(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tens permisos per gestionar productes",
        )

    # 2. Construir els canvis dels camps normals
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

    # 3. Validar l'operació sobre les imatges
    if images and remove_images:
        raise HTTPException(
            status_code=400,
            detail="No pots substituir i eliminar les imatges alhora",
        )

    max_images = 10
    max_size = 5 * 1024 * 1024
    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
    }

    if images and len(images) > max_images:
        raise HTTPException(
            status_code=422,
            detail=f"No pots pujar més de {max_images} imatges",
        )

    # Si remove_images és True, buidem la llista.
    if remove_images:
        changes["image_urls"] = []

    # 4. Validar les imatges noves
    if images:
        for image in images:
            if image.content_type not in allowed_types:
                raise HTTPException(
                    status_code=415,
                    detail=f"Format no permès: {image.filename}",
                )

            content = await image.read()

            if not content:
                raise HTTPException(
                    status_code=400,
                    detail=f"La imatge {image.filename} està buida",
                )

            if len(content) > max_size:
                raise HTTPException(
                    status_code=413,
                    detail=f"La imatge {image.filename} supera els 5 MB",
                )

            await image.seek(0)

    # 5. Comprovar que hi ha algun canvi
    if not changes and not images:
        raise HTTPException(
            status_code=400,
            detail="No has indicat cap camp per actualitzar",
        )

    # 6. Pujar i afegir imatges noves
    storage = None
    uploaded_paths = []

    if images:
        storage = SupabaseService()

        try:
            # Obtenir el producte actual
            current_product = await service.get_conte_mercat_by_id(
                conte_mercat_id,
                user_id=user.id,
            )

            if current_product is None:
                raise HTTPException(
                    status_code=404,
                    detail="Producte no trobat o no tens permisos",
                )

            # Conservar les imatges actuals
            current_image_urls = list(current_product.image_urls or [])

            new_image_urls = []

            for image in images:
                path = await storage.upload_product_image(
                    file=image,
                    product_id=conte_mercat_id,
                )

                uploaded_paths.append(path)

                image_url = storage.get_product_image_url(path)
                new_image_urls.append(image_url)

            # Afegir les noves a les antigues
            changes["image_urls"] = current_image_urls + new_image_urls

        except HTTPException:
            raise

        except Exception as exc:
            for path in uploaded_paths:
                try:
                    await storage.delete_product_image(path)
                except Exception:
                    pass

            raise HTTPException(
                status_code=500,
                detail="Error en afegir les noves imatges",
            ) from exc
    
    # 7. Actualitzar el producte a la base de dades
    try:
        conte_mercat = await service.update_conte_mercat(
            conte_mercat_id=conte_mercat_id,
            user_id=user.id,
            changes=changes,
        )

        if conte_mercat is None:
            # El producte no existeix o no pertany a aquest gestor.
            for path in uploaded_paths:
                try:
                    await storage.delete_product_image(path)
                except Exception:
                    pass

            raise HTTPException(
                status_code=404,
                detail="Producte no trobat o no tens permisos per modificar-lo",
            )

        return conte_mercat

    except HTTPException:
        raise

    except Exception as exc:
        # Si falla l'actualització a la BD, eliminar les imatges noves.
        if storage:
            for path in uploaded_paths:
                try:
                    await storage.delete_product_image(path)
                except Exception:
                    pass

        raise HTTPException(
            status_code=500,
            detail="Error en actualitzar el producte",
        ) from exc
    

@router.delete("/{conte_mercat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conte_mercat(
    conte_mercat_id: UUID,
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    if not await service.is_product_manager(user.id):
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

@router.delete(
    "/{conte_mercat_id}/images",
    response_model=ConteMercatRead,
)
async def delete_conte_mercat_image(
    conte_mercat_id: UUID,
    image_url: Annotated[str, Query(min_length=1)],
    user=Depends(get_current_user),
    service: ConteMercatService = Depends(get_conte_mercat_service),
):
    # 1. Comprovar permisos
    if not await service.is_product_manager(user.id):
        raise HTTPException(
            status_code=403,
            detail="No tens permisos per gestionar productes",
        )

    # 2. Obtenir el producte i comprovar-ne la propietat
    conte_mercat = await service.get_conte_mercat_by_id(
        conte_mercat_id,
        user_id=user.id,
    )

    if conte_mercat is None or conte_mercat.created_by != user.id:
        raise HTTPException(
            status_code=404,
            detail="Producte no trobat o no tens permisos",
        )

    # 3. Comprovar que la URL existeix a la llista del producte
    current_image_urls = list(conte_mercat.image_urls or [])

    if image_url not in current_image_urls:
        raise HTTPException(
            status_code=404,
            detail="Aquesta imatge no existeix en aquest producte",
        )

    # 4. Obtenir el path intern de Supabase
    storage = SupabaseService()

    image_path = storage.get_product_image_path_from_url(
        image_url=image_url,
        product_id=conte_mercat_id,
    )

    # 5. Eliminar el fitxer de Supabase
    try:
        await storage.delete_product_image(image_path)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="No s'ha pogut eliminar la imatge de Supabase",
        ) from exc

    # 6. Eliminar la URL de la base de dades
    updated_image_urls = [
        url for url in current_image_urls
        if url != image_url
    ]

    updated_product = await service.update_conte_mercat(
        conte_mercat_id=conte_mercat_id,
        user_id=user.id,
        changes={
            "image_urls": updated_image_urls,
        },
    )

    if updated_product is None:
        raise HTTPException(
            status_code=404,
            detail="No s'ha pogut actualitzar el producte",
        )

    return updated_product