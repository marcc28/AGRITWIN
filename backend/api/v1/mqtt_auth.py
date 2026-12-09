"""Login checks for the private MQTT broker.

Mosquitto calls these routes. A 200 allows the client. Anything else rejects it.
There is no session: the broker sends the username and password of the client.
"""

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import text
from starlette.responses import Response

from db import AsyncSessionLocal
from services.mqtt_credentials import acl_allowed, backend_login, password_matches

router = APIRouter()


def allow() -> Response:
    return Response(status_code=200)


def reject() -> Response:
    return Response(status_code=401)


class MqttUser(BaseModel):
    username: str = ""
    password: str = ""
    clientid: str | None = None


class MqttAcl(BaseModel):
    username: str = ""
    topic: str = ""
    acc: int = 0
    clientid: str | None = None


async def device_login(username: str, password: str) -> tuple[bool, int | None]:
    """Password check and the garden of a real board. Unknown boards are rejected."""
    if not username or not password:
        return False, None
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text(
                "SELECT field_id, mqtt_password_hash FROM devices "
                "WHERE id = :id AND is_simulated IS FALSE"
            ),
            {"id": username},
        )
        row = result.one_or_none()
    if row is None:
        return False, None
    return password_matches(password, row.mqtt_password_hash), row.field_id


@router.post("/mqtt/auth")
async def mqtt_auth(body: MqttUser) -> Response:
    """Accept the backend account or a board whose password matches."""
    if backend_login(body.username, body.password):
        return allow()
    ok, _field_id = await device_login(body.username, body.password)
    return allow() if ok else reject()


async def field_of(username: str) -> int | None:
    """Garden of a real board. The backend account and unknown ids have none."""
    if not username:
        return None
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text("SELECT field_id FROM devices WHERE id = :id AND is_simulated IS FALSE"),
            {"id": username},
        )
        row = result.one_or_none()
    return None if row is None else row.field_id


@router.post("/mqtt/acl")
async def mqtt_acl(body: MqttAcl) -> Response:
    """A board can publish only on the topic of its own garden."""
    allowed = acl_allowed(
        username=body.username,
        topic=body.topic,
        acc=body.acc,
        field_id=await field_of(body.username),
    )
    return allow() if allowed else reject()
