import os
import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from api.v1.auth import get_current_user
from db import AsyncSessionLocal, Base, User, engine, init_db
from models.user import UserCreate, UserRead
from models.userProfile import UserProfileRead
from services.user_service import UserService
from services.userprofile_service import UserProfileService

# Re-export explícit (per ruff i per importacions)
__all__ = ["AsyncSessionLocal", "Base", "engine", "init_db"]

PRODUCTION = os.environ.get("PRODUCTION") == "True"

router = APIRouter()

BASE_URL = "http://localhost:8000/profile_images/"
UPLOAD_DIR = "app/profile_images/"


async def get_user_profile_service() -> UserProfileService:
    async with AsyncSessionLocal() as session:
        yield UserProfileService(session=session)


async def get_user_service() -> UserService:
    async with AsyncSessionLocal() as session:
        yield UserService(session=session)


def _only_self(current_user: User, user_id: uuid.UUID) -> None:
    """A logged-in user can read and update only their own account."""
    if current_user.id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only access your own account",
        )


@router.get("/users", response_model=list[UserRead])
async def get_users(
    _: User = Depends(get_current_user),
):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Listing users is not allowed",
    )


@router.get(
    "/user_profile",
    response_model=list[UserProfileRead],
)
async def get_user_profiles(
    _: User = Depends(get_current_user),
):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Listing profiles is not allowed",
    )


@router.post("/users", response_model=UserRead)
async def create_user(
    user: UserCreate,
    service: UserService = Depends(get_user_service),
):
    if not user.privacy_terms_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Privacy terms must be accepted",
        )

    if not user.security_terms_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Security terms must be accepted",
        )

    if user.password != user.password_conf:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match",
        )

    return await service.create_user(
        user.username,
        user.email,
        user.password,
        user.privacy_terms_accepted,
        user.security_terms_accepted,
    )


@router.get("/users/{user_id}", response_model=UserRead)
async def get_user(
    user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    service: UserService = Depends(get_user_service),
):
    _only_self(current_user, user_id)
    user = await service.get_user(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get(
    "/user_profile/{user_id}",
    response_model=UserProfileRead,
)
async def get_user_profile(
    user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    service: UserProfileService = Depends(get_user_profile_service),
):
    _only_self(current_user, user_id)
    userprof = await service.get_user_profile(user_id)

    if not userprof:
        raise HTTPException(
            status_code=404,
            detail="User profile not found",
        )

    return userprof


@router.put("/users/{user_id}", response_model=UserRead)
async def update_user(
    user_id: uuid.UUID,
    user: UserCreate,
    current_user: User = Depends(get_current_user),
    service: UserService = Depends(get_user_service),
):
    _only_self(current_user, user_id)
    updated = await service.update_user(
        user_id, user.username, user.password, user.password_conf, user.email
    )
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated
