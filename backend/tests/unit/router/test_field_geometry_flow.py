"""Exercise field geometry and ownership through the API and a real local database."""

from types import SimpleNamespace
from uuid import UUID

import httpx
import pytest
import pytest_asyncio
from fastapi import FastAPI
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from api.v1 import fields
from api.v1.auth import get_current_user
from db.schema import Base, Device, FieldCrop, User, Zone
from services import field_zones_service
from services.fao_crop_catalog import FaoCrop
from tests.unit.services.test_field_geometry_service import HOLE, SQUARE

OWNER = UUID("10000000-0000-4000-a000-000000000001")
OTHER = UUID("10000000-0000-4000-a000-000000000002")
PAYLOAD = {
    "name": "Test field",
    "location": "Sample road, Sample town",
    "field_type": "open_field",
    "soil_type": "loam",
    "size_m2": 1,
    "boundary": SQUARE,
    "excluded_zones": [HOLE],
}


async def test_sections_planting_and_photo_round_trip(field_flow):
    client, sessions, _ = field_flow
    section = [
        {"lat": 0.0001, "lon": 0.0001},
        {"lat": 0.0001, "lon": 0.0002},
        {"lat": 0.0002, "lon": 0.0002},
        {"lat": 0.0002, "lon": 0.0001},
    ]
    photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLsnAAAAABJRU5ErkJggg=="
    body = {
        **PAYLOAD,
        "excluded_zones": [],
        "sections": [{"name": "Zone 1", "points": section}],
        "planting_history": [
            {"crop": "Tomato", "fao_id": "0356", "period": "current", "section": "Zone 1"},
            {"crop": "Lettuce", "fao_id": "0011", "period": "last-year", "section": "Zone 1"},
            {"crop": "Wheat", "fao_id": "0012", "period": "last-year", "section": "Zone 1"},
        ],
        "photo_data": photo,
    }
    created = await client.post("/api/v1/fields", json=body)
    assert created.status_code == 200, created.text
    field_id = created.json()["id"]
    saved = (await client.get(f"/api/v1/fields/{field_id}")).json()
    assert [{"name": z["name"], "points": z["points"]} for z in saved["sections"]] == body[
        "sections"
    ]
    assert saved["planting_history"] == body["planting_history"]
    async with sessions() as session:
        zones = (
            (await session.execute(select(Zone).where(Zone.field_id == field_id))).scalars().all()
        )
        assignments = (
            (await session.execute(select(FieldCrop).where(FieldCrop.field_id == field_id)))
            .scalars()
            .all()
        )
        assert len(zones) == 1
        assert len(assignments) == 1
        assert assignments[0].zone_id == zones[0].id
        assert len(assignments[0].historical_crops) == 2
    assert saved["photo_data"] == photo
    duplicate_names = await client.put(
        f"/api/v1/fields/{field_id}",
        json={**body, "sections": [body["sections"][0], body["sections"][0]]},
    )
    assert duplicate_names.status_code == 400
    invalid = await client.put(
        f"/api/v1/fields/{field_id}", json={**body, "photo_data": "data:image/jpeg;base64,SGVsbG8="}
    )
    assert invalid.status_code == 400
    removed = await client.put(f"/api/v1/fields/{field_id}", json={**body, "photo_data": None})
    assert removed.status_code == 200, removed.text
    assert removed.json()["photo_data"] is None
    assert (await client.delete(f"/api/v1/fields/{field_id}")).status_code == 200
    assert (await client.get(f"/api/v1/fields/{field_id}")).status_code == 404


async def test_same_fao_crop_can_be_current_in_zones_of_different_fields(field_flow):
    client, sessions, _ = field_flow
    first = {
        "name": "North",
        "points": [
            {"lat": 0.0001, "lon": 0.0001},
            {"lat": 0.0001, "lon": 0.0002},
            {"lat": 0.0002, "lon": 0.0002},
        ],
    }
    second = {
        "name": "South",
        "points": [
            {"lat": 0.0007, "lon": 0.0007},
            {"lat": 0.0007, "lon": 0.0008},
            {"lat": 0.0008, "lon": 0.0008},
        ],
    }
    body = {
        **PAYLOAD,
        "excluded_zones": [],
        "sections": [first, second],
        "planting_history": [
            {"crop": "Tomato", "fao_id": "0356", "period": "current", "section": "North"},
            {"crop": "Tomato", "fao_id": "0356", "period": "current", "section": "South"},
        ],
    }
    one = await client.post("/api/v1/fields", json=body)
    two = await client.post("/api/v1/fields", json={**body, "name": "Second field"})
    assert one.status_code == two.status_code == 200
    async with sessions() as session:
        rows = (await session.execute(select(FieldCrop).order_by(FieldCrop.id))).scalars().all()
        assert len(rows) == 4
        assert len({row.zone_id for row in rows}) == 4
        assert len({row.crop_id for row in rows}) == 1
    zones = (await client.get(f"/api/v1/fields/{one.json()['id']}/zones")).json()
    assert {zone["name"] for zone in zones} == {"North", "South"}


async def test_rejects_unselected_crop_and_two_current_crops_in_one_zone(field_flow):
    client, _, _ = field_flow
    body = {
        **PAYLOAD,
        "excluded_zones": [],
        "planting_history": [{"crop": "Not in FAO", "period": "current", "section": None}],
    }
    invalid = await client.post("/api/v1/fields", json=body)
    assert invalid.status_code == 400
    assert "FAO suggestions" in invalid.json()["detail"]
    conflict = await client.post(
        "/api/v1/fields",
        json={
            **body,
            "planting_history": [
                {"crop": "Tomato", "fao_id": "0356", "period": "current", "section": None},
                {"crop": "Lettuce", "fao_id": "0011", "period": "current", "section": None},
            ],
        },
    )
    assert conflict.status_code == 400
    assert "only one current crop" in conflict.json()["detail"]


async def test_edit_preserves_omitted_zones_and_can_clear_crop_history(field_flow):
    client, sessions, _ = field_flow
    section = {
        "name": "North",
        "points": [
            {"lat": 0.0001, "lon": 0.0001},
            {"lat": 0.0001, "lon": 0.0002},
            {"lat": 0.0002, "lon": 0.0002},
        ],
    }
    body = {
        **PAYLOAD,
        "excluded_zones": [],
        "sections": [section],
        "planting_history": [
            {"crop": "Tomato", "fao_id": "0356", "period": "current", "section": "North"},
        ],
    }
    created = await client.post("/api/v1/fields", json=body)
    assert created.status_code == 200, created.text
    field_id = created.json()["id"]
    renamed = await client.put(
        f"/api/v1/fields/{field_id}",
        json={
            key: value
            for key, value in {**body, "name": "Renamed"}.items()
            if key not in {"sections", "planting_history"}
        },
    )
    assert renamed.status_code == 200, renamed.text
    assert len(renamed.json()["sections"]) == 1
    assert len(renamed.json()["planting_history"]) == 1
    cleared = await client.put(
        f"/api/v1/fields/{field_id}",
        json={**body, "planting_history": []},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["planting_history"] == []
    async with sessions() as session:
        assignments = (
            (await session.execute(select(FieldCrop).where(FieldCrop.field_id == field_id)))
            .scalars()
            .all()
        )
        assert assignments == []


async def test_first_drawn_zone_replaces_unused_whole_field_zone(field_flow):
    client, _, _ = field_flow
    body = {**PAYLOAD, "excluded_zones": []}
    created = await client.post("/api/v1/fields", json=body)
    assert created.status_code == 200, created.text
    field_id = created.json()["id"]
    before = (await client.get(f"/api/v1/fields/{field_id}/zones")).json()
    assert [zone["name"] for zone in before] == ["Whole field"]
    section = {
        "name": "North",
        "points": [
            {"lat": 0.0001, "lon": 0.0001},
            {"lat": 0.0001, "lon": 0.0002},
            {"lat": 0.0002, "lon": 0.0002},
        ],
    }
    updated = await client.put(f"/api/v1/fields/{field_id}", json={**body, "sections": [section]})
    assert updated.status_code == 200, updated.text
    after = (await client.get(f"/api/v1/fields/{field_id}/zones")).json()
    assert [zone["name"] for zone in after] == ["North"]


@pytest_asyncio.fixture
async def field_flow(monkeypatch):
    async def fake_catalog():
        return [
            FaoCrop("0356", "Tomato", None, None, ("Tomato",)),
            FaoCrop("0011", "Lettuce", None, None, ("Lettuce",)),
            FaoCrop("0012", "Wheat", None, None, ("Wheat",)),
        ]

    monkeypatch.setattr(field_zones_service.fao_crop_catalog, "all", fake_catalog)
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        async with sessions() as session:
            session.add(
                User(id=OWNER, username="owner", email="owner@example.com", password_hash="x")
            )
            await session.commit()
        monkeypatch.setattr(fields, "AsyncSessionLocal", sessions)
        app = FastAPI()
        app.include_router(fields.router, prefix="/api/v1")
        # SQLite's untyped raw SQL bindings use the UUID's stored hex representation.
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=OWNER.hex)
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            yield client, sessions, app
    finally:
        await engine.dispose()


async def create_drawn_field(client):
    response = await client.post("/api/v1/fields", json=PAYLOAD)
    assert response.status_code == 200, response.text
    return response.json()


async def test_geometry_round_trip_and_device_counts(field_flow):
    client, sessions, _ = field_flow
    created = await create_drawn_field(client)
    assert created["size_m2"] == 11869.78
    assert created["boundary"] == SQUARE
    assert created["excluded_zones"] == [HOLE]
    async with sessions() as session:
        session.add_all(
            [
                Device(id="online", field_id=created["id"], battery_status=True),
                Device(id="offline", field_id=created["id"], battery_status=False),
            ]
        )
        await session.commit()
    for path in ("/api/v1/fields", f"/api/v1/fields/{created['id']}"):
        response = await client.get(path)
        assert response.status_code == 200, response.text
        result = response.json()[0] if isinstance(response.json(), list) else response.json()
        assert result["boundary"] == SQUARE
        assert result["excluded_zones"] == [HOLE]
        assert result["device_count"] == 2
        assert result["devices_online"] == 1


@pytest.mark.parametrize("clear", [False, True])
async def test_update_preserves_or_explicitly_clears_geometry(field_flow, clear):
    client, _, _ = field_flow
    created = await create_drawn_field(client)
    body = {k: created[k] for k in ("name", "location", "field_type", "soil_type", "size_m2")}
    if clear:
        body.update(boundary=None, excluded_zones=[], size_m2=500)
    response = await client.put(f"/api/v1/fields/{created['id']}", json=body)
    assert response.status_code == 200, response.text
    saved = (await client.get(f"/api/v1/fields/{created['id']}")).json()
    assert saved["boundary"] == (None if clear else SQUARE)
    assert saved["excluded_zones"] == ([] if clear else [HOLE])
    assert saved["size_m2"] == (500 if clear else 11869.78)


async def test_replacing_geometry_recalculates_area(field_flow):
    client, _, _ = field_flow
    created = await create_drawn_field(client)
    body = {**PAYLOAD, "excluded_zones": [], "size_m2": 999}
    response = await client.put(f"/api/v1/fields/{created['id']}", json=body)
    assert response.status_code == 200, response.text
    assert response.json()["size_m2"] == 12364.35
    assert response.json()["excluded_zones"] == []


async def test_another_owner_cannot_read_or_replace_geometry(field_flow):
    client, _, app = field_flow
    created = await create_drawn_field(client)
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=OTHER.hex)
    assert (await client.get("/api/v1/fields")).json() == []
    path = f"/api/v1/fields/{created['id']}"
    assert (await client.get(path)).status_code == 404
    assert (await client.put(path, json=PAYLOAD)).status_code == 404
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=OWNER.hex)
    assert (await client.get(path)).json()["excluded_zones"] == [HOLE]


async def test_a_drawn_boundary_supplies_required_coordinates_and_area(field_flow):
    client, _, _ = field_flow
    response = await client.post(
        "/api/v1/fields", json={**PAYLOAD, "location": None, "size_m2": None}
    )
    assert response.status_code == 200, response.text
    assert response.json()["size_m2"] == 11869.78
    assert response.json()["lat"] is not None


async def test_coordinate_only_location_and_manual_address_edits_round_trip(field_flow):
    client, _, _ = field_flow
    body = {
        **PAYLOAD,
        "location": None,
        "boundary": None,
        "excluded_zones": [],
        "size_m2": 25,
        "lat": 41.6,
        "lon": 0.6,
        "soil_type": None,
    }
    response = await client.post("/api/v1/fields", json=body)
    assert response.status_code == 200, response.text
    saved = response.json()
    assert saved["location"] is None
    assert saved["lat"] == 41.6
    assert saved["soil_type"] is None
    response = await client.put(
        f"/api/v1/fields/{saved['id']}",
        json={**body, "location": "Lleida", "lat": None, "lon": None},
    )
    assert response.status_code == 200, response.text
    assert response.json()["lat"] is None
    assert response.json()["lon"] is None
    assert response.json()["location"] == "Lleida"
