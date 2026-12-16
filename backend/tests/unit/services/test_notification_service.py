import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

from datetime import date, datetime
from uuid import UUID

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

import services.notification_service as notifications
from db.schema import (
    Base,
    Field,
    GardenTask,
    PushToken,
    User,
    UserProfile,
    WeatherCache,
)
from services.notification_service import NotificationService, notify_board_stopped

CINTA = UUID("b0a70000-0000-4000-a000-00000000000a")
MARC = UUID("b0a70000-0000-4000-a000-00000000000b")
TODAY = date(2026, 12, 13)
GONE = "ExponentPushToken[gone]"


@pytest.fixture
def sent(monkeypatch):
    """Messages sent to Expo. The token GONE is a phone without the app."""
    calls = []

    def fake_send(messages):
        calls.append(messages)
        return [m["to"] for m in messages if m["to"] == GONE]

    monkeypatch.setattr(notifications, "send_push", fake_send)
    monkeypatch.setattr(notifications, "madrid_today", lambda: TODAY)
    return calls


@pytest.fixture
async def db():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        session.add_all(
            [
                User(id=CINTA, username="cinta", email="cinta@example.com", password_hash="x"),
                User(id=MARC, username="marc", email="marc@example.com", password_hash="x"),
            ]
        )
        await session.flush()
        session.add(UserProfile(id=CINTA, name="Cinta", language="es"))
        session.add_all(
            [Field(id=1, user_id=CINTA, name="Hort"), Field(id=2, user_id=MARC, name="Camp")]
        )
        await session.commit()
        yield session
    await engine.dispose()


async def tokens(db) -> list[str]:
    return list(await db.scalars(select(PushToken.token).order_by(PushToken.token)))


async def test_a_phone_token_is_saved_once_and_moves_to_the_last_user(db):
    service = NotificationService(db)

    await service.save_token(CINTA, "ExponentPushToken[a]")
    await service.save_token(CINTA, "ExponentPushToken[a]")
    row = await db.scalar(select(PushToken))
    row.tasks_notified_on = TODAY
    await db.commit()
    await service.save_token(MARC, "ExponentPushToken[a]")

    row = await db.scalar(select(PushToken))
    assert await tokens(db) == ["ExponentPushToken[a]"]
    assert (row.user_id, row.tasks_notified_on) == (MARC, None)


async def test_a_weather_alert_is_sent_once_per_new_type(db, sent):
    service = NotificationService(db)
    await service.save_token(CINTA, "ExponentPushToken[a]")
    db.add(
        WeatherCache(
            field_id=1, alert_active=True, alert_type="rain", alert_message="Se prevé lluvia"
        )
    )
    await db.commit()

    assert await service.send_weather_alerts() == 1
    assert sent[-1][0]["title"] == "Alerta del tiempo en Hort"
    assert sent[-1][0]["body"] == "Se prevé lluvia"
    assert sent[-1][0]["data"] == {"type": "weather_alert", "field_id": 1}
    assert await service.send_weather_alerts() == 0

    cache = await db.get(WeatherCache, 1)
    cache.alert_type = "rain,wind"
    await db.commit()
    assert await service.send_weather_alerts() == 1


async def test_an_alert_that_ends_can_be_sent_again_later(db, sent):
    service = NotificationService(db)
    await service.save_token(CINTA, "ExponentPushToken[a]")
    db.add(WeatherCache(field_id=1, alert_active=True, alert_type="frost", alert_message="Gelada"))
    await db.commit()
    await service.send_weather_alerts()

    cache = await db.get(WeatherCache, 1)
    cache.alert_active = False
    await db.commit()
    assert await service.send_weather_alerts() == 0
    assert (await db.get(WeatherCache, 1)).alert_notified is None

    cache.alert_active = True
    await db.commit()
    assert await service.send_weather_alerts() == 1


async def test_users_who_turned_off_alerts_or_have_no_phone_are_skipped(db, sent):
    service = NotificationService(db)
    profile = await db.get(UserProfile, CINTA)
    profile.weather_alerts_enabled = False
    await service.save_token(CINTA, "ExponentPushToken[a]")
    db.add_all(
        [
            WeatherCache(field_id=1, alert_active=True, alert_type="rain", alert_message="x"),
            WeatherCache(field_id=2, alert_active=True, alert_type="wind", alert_message="y"),
        ]
    )
    await db.commit()

    assert await service.send_weather_alerts() == 0
    assert (await db.get(WeatherCache, 2)).alert_notified == "wind"


async def test_the_tasks_of_today_are_sent_once_a_day(db, sent):
    service = NotificationService(db)
    await service.save_token(CINTA, "ExponentPushToken[a]")
    await service.save_token(MARC, "ExponentPushToken[m]")
    db.add_all(
        [
            GardenTask(field_id=1, kind="task", title="Regar", source="user", due_on=TODAY),
            GardenTask(field_id=1, kind="task", title="Podar", source="user", due_on=TODAY),
            GardenTask(field_id=1, kind="recommendation", title="x", source="user", due_on=TODAY),
            GardenTask(
                field_id=1, kind="task", title="Ahir", source="user", due_on=date(2026, 12, 12)
            ),
            GardenTask(field_id=2, kind="task", title="Collir", source="user", due_on=TODAY),
            GardenTask(
                field_id=2,
                kind="task",
                title="Fet",
                source="user",
                due_on=TODAY,
                completed_at=datetime(2026, 12, 13, 9, 0),
            ),
        ]
    )
    await db.commit()

    assert await service.send_tasks_today() == 2
    by_token = {m["to"]: m for m in sent[-1]}
    assert by_token["ExponentPushToken[a]"]["body"] == "Tareas pendientes para hoy: 2"
    assert by_token["ExponentPushToken[m]"]["title"] == "Tasques d'avui"
    assert by_token["ExponentPushToken[m]"]["body"] == "Tasques pendents per avui: 1"
    assert await service.send_tasks_today() == 0


async def test_no_notifications_when_the_user_turned_them_off(db, sent):
    service = NotificationService(db)
    profile = await db.get(UserProfile, CINTA)
    profile.notifications_enabled = False
    await service.save_token(CINTA, "ExponentPushToken[a]")
    db.add(GardenTask(field_id=1, kind="task", title="Regar", source="user", due_on=TODAY))
    await db.commit()

    assert await service.send_tasks_today() == 0
    assert sent == [[]]


async def test_tokens_of_phones_without_the_app_are_deleted(db, sent):
    service = NotificationService(db)
    await service.save_token(CINTA, "ExponentPushToken[a]")
    await service.save_token(CINTA, GONE)
    db.add(GardenTask(field_id=1, kind="task", title="Regar", source="user", due_on=TODAY))
    await db.commit()

    assert await service.send_tasks_today() == 2
    assert await tokens(db) == ["ExponentPushToken[a]"]


OWNER = {
    "field_id": 1,
    "garden": "Hort",
    "language": "it",
    "enabled": True,
    "tokens": ["ExponentPushToken[a]", GONE],
}


def test_a_board_that_stops_notifies_every_phone_of_the_owner(monkeypatch, sent):
    deleted = []
    monkeypatch.setattr(notifications, "get_board_owner", lambda device_id: OWNER)
    monkeypatch.setattr(notifications, "delete_push_tokens", deleted.append)

    notify_board_stopped("esp32_01")

    assert [m["to"] for m in sent[-1]] == OWNER["tokens"]
    assert sent[-1][0]["title"] == "Una scheda ha smesso di inviare"
    assert sent[-1][0]["body"].startswith("Hort: ")
    assert sent[-1][0]["data"] == {"type": "board_stopped", "field_id": 1}
    assert deleted == [[GONE]]


@pytest.mark.parametrize(
    "owner",
    [None, {**OWNER, "enabled": False}, {**OWNER, "tokens": []}],
)
def test_a_board_that_stops_without_anyone_to_notify_sends_nothing(monkeypatch, sent, owner):
    monkeypatch.setattr(notifications, "get_board_owner", lambda device_id: owner)

    notify_board_stopped("esp32_01")

    assert sent == []
