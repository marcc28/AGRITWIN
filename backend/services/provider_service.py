from fastapi import HTTPException
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import Provider, User, UserConsent, UserProfile
from models.provider import ProviderCreate
from utils.nif_validator import identificar_nif

password_hash = PasswordHash.recommended()

TERMS_VERSION = "1.0"


class ProviderService:
    def __init__(self, session: AsyncSession):
        self._db = session

    async def create_provider_user(
        self,
        data: ProviderCreate,
    ) -> Provider:

        # Validar contrasenyes
        if data.password != data.password_conf:
            raise HTTPException(
                status_code=400,
                detail="PASSWORDS_DO_NOT_MATCH",
            )

        # Validar consentiments
        if not data.privacy_terms_accepted:
            raise HTTPException(
                status_code=400,
                detail="PRIVACY_TERMS_REQUIRED",
            )

        if not data.security_terms_accepted:
            raise HTTPException(
                status_code=400,
                detail="SECURITY_TERMS_REQUIRED",
            )

        # Normalitzar i validar NIF
        tax_id = (
            data.tax_id.strip()
            .upper()
            .replace(" ", "")
            .replace("-", "")
        )

        nif_error = identificar_nif(tax_id)

        if nif_error:
            raise HTTPException(
                status_code=422,
                detail="TAX_ID_INVALID",
            )

        try:
            # Comprovar email
            result = await self._db.execute(
                select(User).where(User.email == data.email)
            )
            if result.scalar_one_or_none():
                raise HTTPException(
                    status_code=409,
                    detail="EMAIL_ALREADY_REGISTERED",
                )

            # Comprovar username
            result = await self._db.execute(
                select(User).where(User.username == data.username)
            )
            if result.scalar_one_or_none():
                raise HTTPException(
                    status_code=409,
                    detail="USERNAME_ALREADY_REGISTERED",
                )

            # Comprovar NIF
            result = await self._db.execute(
                select(Provider).where(Provider.tax_id == tax_id)
            )
            if result.scalar_one_or_none():
                raise HTTPException(
                    status_code=409,
                    detail="TAX_ID_ALREADY_REGISTERED",
                )

            # Crear usuari
            user = User(
                username=data.username,
                email=data.email,
                password_hash=password_hash.hash(data.password),
                account_type=data.account_type,
            )

            self._db.add(user)
            await self._db.flush()

            # Crear perfil d'usuari
            profile = UserProfile(
                id=user.id,
                name=user.username,
                user=user,
            )
            self._db.add(profile)

            # Crear consentiment
            consent = UserConsent(
                user_id=user.id,
                document_version=TERMS_VERSION,
            )
            self._db.add(consent)

            # Crear perfil de proveïdor associat a l'usuari
            provider = Provider(
                user_id=user.id,
                tax_id=tax_id,
                business_name=data.business_name,
                description=data.description,
                phone=data.phone,
                address=data.address,
            )
            self._db.add(provider)

            await self._db.commit()
            await self._db.refresh(provider)

            return provider

        except HTTPException:
            await self._db.rollback()
            raise

        except IntegrityError as exc:
            await self._db.rollback()
            raise HTTPException(
                status_code=409,
                detail="REGISTRATION_CONFLICT",
            ) from exc

        except Exception:
            await self._db.rollback()
            raise

    async def is_product_manager(self, user_id) -> bool:
        result = await self._db.execute(
            select(Provider.user_id)
            .join(User, User.id == Provider.user_id)
            .where(
                Provider.user_id == user_id,
                User.account_type.in_(["provider", "client_provider"]),
            )
        )

        return result.scalar_one_or_none() is not None