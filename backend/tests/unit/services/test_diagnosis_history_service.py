import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

from datetime import datetime
from uuid import UUID

import pytest
from sqlalchemy import event, func, select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from db.schema import Base, Field, PlantDiagnosisRecord, User
from models.diagnosis import PlantDiagnosis
from services.diagnosis_history_service import DiagnosisHistoryService

OWNER = UUID("d1a90000-0000-4000-a000-00000000000a")
OTHER = UUID("d1a90000-0000-4000-a000-00000000000b")

TOMATO = PlantDiagnosis(
    name="Tomàquet",
    healthy=True,
    confidence=0.99,
    advice="A punt per collir.",
    photo_description="Tomàquets vermells a la mata.",
    harvest="ready",
    provider="gemini",
)
MILDEW = PlantDiagnosis(name="Míldiu", healthy=False, confidence=0.6, provider="plantnet")


@pytest.fixture
async def session():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine.sync_engine, "connect")
    def foreign_keys_on(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as db:
        db.add_all(
            [
                User(id=OWNER, username="cinta", email="cinta@example.com", password_hash="x"),
                User(id=OTHER, username="marc", email="marc@example.com", password_hash="x"),
            ]
        )
        await db.flush()
        db.add_all(
            [
                Field(id=1, user_id=OWNER, name="Hort"),
                Field(id=2, user_id=OWNER, name="Camp buit"),
                Field(id=3, user_id=OTHER, name="Altre"),
            ]
        )
        await db.commit()
        yield db
    await engine.dispose()


async def test_a_diagnosis_is_saved_with_its_garden_date_and_description(session):
    saved = await DiagnosisHistoryService(session).save(1, TOMATO)

    assert saved.id is not None
    assert saved.field_id == 1
    assert isinstance(saved.created_at, datetime)
    assert saved.model_dump(exclude={"id", "field_id", "created_at"}) == TOMATO.model_dump()


async def test_the_list_is_newest_first(session):
    service = DiagnosisHistoryService(session)
    first = await service.save(1, TOMATO)
    second = await service.save(1, MILDEW)
    await session.execute(
        text("UPDATE plant_diagnoses SET created_at = :date WHERE id = :id"),
        {"date": datetime(2026, 11, 1, 9, 0), "id": first.id},
    )
    await session.commit()

    result = await service.list_diagnoses(OWNER, 1)

    assert [item.id for item in result] == [second.id, first.id]


async def test_a_garden_without_diagnoses_returns_an_empty_list(session):
    assert await DiagnosisHistoryService(session).list_diagnoses(OWNER, 2) == []


async def test_the_garden_of_another_user_is_rejected(session):
    service = DiagnosisHistoryService(session)
    await service.save(3, MILDEW)

    assert await service.owns_field(OWNER, 3) is False
    assert await service.list_diagnoses(OWNER, 3) is None
    assert await service.owns_field(OTHER, 3) is True


async def test_a_garden_that_does_not_exist_is_rejected(session):
    assert await DiagnosisHistoryService(session).list_diagnoses(OWNER, 99) is None


async def test_deleting_the_garden_deletes_its_diagnoses(session):
    service = DiagnosisHistoryService(session)
    await service.save(1, TOMATO)
    await service.save(1, MILDEW)
    await service.save(2, TOMATO)

    await session.execute(text("DELETE FROM fields WHERE id = 1"))
    await session.commit()

    remaining = await session.scalars(select(PlantDiagnosisRecord.field_id))
    assert list(remaining) == [2]
    assert await session.scalar(select(func.count()).select_from(PlantDiagnosisRecord)) == 1
