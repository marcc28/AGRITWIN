from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    password_conf: str
    privacy_terms_accepted: bool
    security_terms_accepted: bool
    # The legacy /users endpoint is for client accounts; providers use /providers.
    account_type: Literal["client"] = "client"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    username: str
    email: EmailStr
