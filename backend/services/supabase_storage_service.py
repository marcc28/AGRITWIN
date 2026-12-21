import os
import uuid
from pathlib import Path
from urllib.parse import unquote, urlsplit

from fastapi import HTTPException, UploadFile
from supabase import create_client

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_KEY = os.environ["SUPABASE_SECRET_KEY"]


MAX_IMAGE_BYTES = 5 * 1024 * 1024


async def read_bounded_image(file: UploadFile) -> bytes:
    # UploadFile may be spooled on disk: never copy an unbounded upload into RAM.
    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image cannot exceed 5 MB")
    return content


class SupabaseService:
    def __init__(self):
        self.supabase = create_client(
            SUPABASE_URL,
            SUPABASE_KEY,
        )

    async def upload_image(
        self,
        file: UploadFile,
        user_id: uuid.UUID,
    ) -> str:
        # Mètode existent per a les imatges de perfil
        file_bytes = await read_bounded_image(file)
        extension = Path(file.filename or "").suffix or ".jpg"
        filename = f"{user_id}{extension}"

        self.supabase.storage.from_("profile_images").upload(
            path=filename,
            file=file_bytes,
            file_options={"content-type": file.content_type},
        )

        return filename

    async def delete_image(self, filename: str):
        self.supabase.storage.from_("profile_images").remove([filename])

    async def upload_product_image(
        self,
        file: UploadFile,
        product_id: uuid.UUID,
    ) -> str:
        allowed_types = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
        }

        extension = allowed_types.get(file.content_type)

        if extension is None:
            raise HTTPException(
                status_code=415,
                detail="Format d'imatge no permès",
            )

        content = await read_bounded_image(file)

        if not content:
            raise HTTPException(
                status_code=400,
                detail="El fitxer és buit",
            )

        # Ruta única per a cada imatge
        path = f"{product_id}/{uuid.uuid4()}{extension}"

        self.supabase.storage.from_("conte-mercat").upload(
            path=path,
            file=content,
            file_options={
                "content-type": file.content_type,
                "upsert": "false",
            },
        )

        return path

    async def delete_product_image(self, path: str):
        self.supabase.storage.from_("conte-mercat").remove([path])

    def get_product_image_url(self, path: str) -> str:
        return self.supabase.storage.from_("conte-mercat").get_public_url(path)

    async def upload_anunce_image(
        self,
        file: UploadFile,
        anunce_id: uuid.UUID,
    ) -> str:
        allowed_types = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
        }

        extension = allowed_types.get(file.content_type)

        if extension is None:
            raise HTTPException(
                status_code=415,
                detail="Format d'imatge no permès",
            )

        content = await read_bounded_image(file)

        if not content:
            raise HTTPException(
                status_code=400,
                detail="El fitxer és buit",
            )

        path = f"{anunce_id}/{uuid.uuid4()}{extension}"

        self.supabase.storage.from_("anunces").upload(
            path=path,
            file=content,
            file_options={
                "content-type": file.content_type,
                "upsert": "false",
            },
        )

        return path

    async def delete_anunce_image(self, path: str):
        self.supabase.storage.from_("anunces").remove([path])

    def get_anunce_image_url(self, path: str) -> str:
        return self.supabase.storage.from_("anunces").get_public_url(path)

    def get_product_image_path_from_url(
        self,
        image_url: str,
        product_id: uuid.UUID,
    ) -> str:
        parsed_url = urlsplit(image_url)
        parsed_base = urlsplit(SUPABASE_URL)

        # Comprovar que la URL pertany al nostre projecte Supabase
        if parsed_url.scheme != parsed_base.scheme or parsed_url.netloc != parsed_base.netloc:
            raise HTTPException(
                status_code=400,
                detail="La URL no pertany al nostre Supabase",
            )

        base_path = parsed_base.path.rstrip("/")
        expected_prefix = f"{base_path}/storage/v1/object/public/conte-mercat/"

        decoded_path = unquote(parsed_url.path)

        if not decoded_path.startswith(expected_prefix):
            raise HTTPException(
                status_code=400,
                detail="La URL no correspon al bucket de productes",
            )

        relative_path = decoded_path[len(expected_prefix) :]
        parts = relative_path.split("/")

        # El path ha de ser: ID_PRODUCTE/nom_fitxer
        if (
            len(parts) != 2
            or parts[0] != str(product_id)
            or not parts[1]
            or parts[1] in {".", ".."}
        ):
            raise HTTPException(
                status_code=400,
                detail="La imatge no correspon a aquest producte",
            )

        return relative_path
