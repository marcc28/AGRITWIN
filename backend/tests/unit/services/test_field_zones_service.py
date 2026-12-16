"""Exercise the persisted zone and crop lifecycle against a real SQLAlchemy session."""

from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from db.schema import Base, Crop, FieldCrop, Zone
from services.fao_crop_catalog import FaoCrop
from services.field_zones_service import read_field_zones, resolve_fao_crop, save_field_zones


@pytest.fixture
async def session():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as db:
        yield db
    await engine.dispose()


@pytest.fixture
def catalog(monkeypatch):
    crops = [
        FaoCrop("100", "Wheat", "Triticum aestivum", "Poaceae", ("Wheat", "Blat")),
        FaoCrop("200", "Tomato", "Solanum lycopersicum", "Solanaceae", ("Tomato",)),
    ]
    monkeypatch.setattr(
        "services.field_zones_service.fao_crop_catalog.all", AsyncMock(return_value=crops)
    )
    return crops


@pytest.mark.asyncio
async def test_create_read_edit_and_remove_saved_zones(session, catalog):
    north = [{"lat": 41.0, "lon": 2.0}]
    south = [{"lat": 41.1, "lon": 2.1}]
    await save_field_zones(
        session,
        7,
        [{"name": "North", "points": north}, {"name": "South", "points": south}],
        None,
        [
            {"crop": "Wheat", "fao_id": "100", "period": "current", "section": "North"},
            {"crop": "Tomato", "fao_id": "200", "period": "last-year", "section": "North"},
            {"crop": "Tomato", "fao_id": "200", "period": "current", "section": "South"},
        ],
    )
    sections, history = await read_field_zones(session, 7)
    assert {zone["name"] for zone in sections} == {"North", "South"}
    assert {(item["section"], item["crop"], item["period"]) for item in history} == {
        ("North", "Wheat", "current"),
        ("North", "Tomato", "last-year"),
        ("South", "Tomato", "current"),
    }
    assert len((await session.scalars(select(FieldCrop))).all()) == 2

    north_id = next(zone["id"] for zone in sections if zone["name"] == "North")
    await save_field_zones(
        session,
        7,
        [{"id": north_id, "name": "Upper", "points": south}],
        None,
        [{"crop": "Wheat", "fao_id": "100", "period": "current", "section": "North"}],
    )
    sections, history = await read_field_zones(session, 7)
    assert sections == [{"id": north_id, "name": "Upper", "points": south}]
    assert history[0]["section"] == "Upper"
    await session.flush()
    assert len((await session.scalars(select(FieldCrop))).all()) == 1


@pytest.mark.asyncio
async def test_virtual_whole_field_and_empty_history(session, catalog):
    boundary = [{"lat": 40.0, "lon": 1.0}]
    await save_field_zones(
        session,
        8,
        [],
        boundary,
        [{"crop": "Wheat", "fao_id": "100", "period": "current"}],
    )
    assert await read_field_zones(session, 8) == ([], [])
    virtual = (await session.scalars(select(Zone).where(Zone.field_id == 8))).one()
    assert virtual.is_virtual and virtual.points == boundary
    assert (await session.scalars(select(FieldCrop).where(FieldCrop.zone_id == virtual.id))).one()

    replacement = [{"lat": 40.2, "lon": 1.2}]
    await save_field_zones(session, 8, [], replacement, None)
    assert virtual.points == replacement
    await save_field_zones(session, 8, [{"name": "Real", "points": boundary}], None, [])
    await session.flush()
    assert await read_field_zones(session, 8) == (
        [
            {
                "id": (await session.scalars(select(Zone).where(Zone.name == "Real"))).one().id,
                "name": "Real",
                "points": boundary,
            }
        ],
        [],
    )


@pytest.mark.asyncio
async def test_reject_invalid_crop_and_conflicting_assignments(session, catalog):
    with pytest.raises(ValueError, match="FAO suggestions"):
        await resolve_fao_crop(session, "missing", "Unknown")
    with pytest.raises(ValueError, match="FAO suggestions"):
        await resolve_fao_crop(session, None, "Wheatish")
    crop = await resolve_fao_crop(session, None, "blat")
    assert crop.fao_id == "100"
    assert await resolve_fao_crop(session, "100", "Wheat") is crop

    await save_field_zones(session, 9, [{"name": "East", "points": []}], None, None)
    with pytest.raises(ValueError, match="unknown zone"):
        await save_field_zones(
            session,
            9,
            [{"name": "East", "points": []}],
            None,
            [{"crop": "Wheat", "fao_id": "100", "period": "current", "section": "West"}],
        )
    with pytest.raises(ValueError, match="only one current crop"):
        await save_field_zones(
            session,
            9,
            [{"name": "East", "points": []}],
            None,
            [
                {"crop": "Wheat", "fao_id": "100", "period": "current", "section": "East"},
                {"crop": "Tomato", "fao_id": "200", "period": "current", "section": "East"},
            ],
        )


@pytest.mark.asyncio
async def test_existing_crop_is_enriched_with_fao_id(session, catalog):
    legacy = Crop(name="Tomato", aliases=[])
    session.add(legacy)
    await session.flush()
    resolved = await resolve_fao_crop(session, "200", "Tomato")
    assert resolved is legacy
    assert resolved.fao_id == "200"
    assert resolved.aliases == ["Tomato"]
