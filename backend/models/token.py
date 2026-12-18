from typing import Literal

from pydantic import BaseModel


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str
    account_type: Literal["client", "provider", "client_provider"]
    username: str | None = None


class TokenData(BaseModel):
    username: str | None = None


class LoginRequest(BaseModel):
    username: str
    password: str | None = None
    account_type: str
