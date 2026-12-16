import os
from uuid import UUID

# Set a fallback database URL for CI environments before importing db.database
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)

import asyncio
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from api.v1 import auth
from api.v1.twin import get_twin_forecast_service, router
from db.schema import Base, Crop, Device, Field, FieldCrop, Telemetry, User, Zone
from models.weather import (
    CurrentWeather,
    DailyForecast,
    WeatherCondition,
    WeatherForecastResponse,
    WeatherLocation,
    Wind,
)
from services.twin_forecast_service import TwinForecastService, sky_of
from services.weather_service import WeatherDataError

# Full flow of the 3D digital twin data (#315): route -> service -> database.
# The weather provider is replaced by FakeWeather; the database is an
# in-memory SQLite, like in test_weather_flow.py.

ANNA = UUID("a11a0000-0000-4000-a000-000000000315")
PERE = UUID("9e7e0000-0000-4000-a000-000000000315")
TODAY = datetime.now(UTC).date()


def condition(main):
    return WeatherCondition(main=main, description=main.lower(), icon="01d")


def daily(day_offset, main="Clear", temp_min=18.0, temp_max=32.0, rain=0.0, probability=0.0):
    return DailyForecast(
        date=TODAY + timedelta(days=day_offset),
        temp_min=temp_min,
        temp_max=temp_max,
        rain_probability=probability,
        rain_mm=rain,
        condition=condition(main),
        wind=Wind(speed=8),
    )


class FakeWeather:
    def __init__(self, days=None, error=None):
        self.days = days or [
            daily(0),
            daily(1, "Clouds"),
            daily(2, "Rain", 15, 21, rain=12, probability=90),
            daily(3, "Thunderstorm", 16, 24, rain=3, probability=70),
            daily(4),
        ]
        self.error = error
        self.calls = []

    async def get_forecast(self, field_id, units="metric", lang=None, days=5, username=None):
        self.calls.append({"field_id": field_id, "days": days, "username": username})
        if self.error:
            raise self.error
        return WeatherForecastResponse(
            units=units,
            location=WeatherLocation(field_id=field_id, latitude=41.6, longitude=0.6),
            current=CurrentWeather(
                observed_at=datetime.now(UTC),
                temperature=25,
                feels_like=25,
                humidity=40,
                pressure=1015,
                clouds=0,
                condition=condition("Clear"),
                wind=Wind(speed=8),
            ),
            daily=self.days[:days],
        )


async def create_database(engine):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        session.add_all(
            [
                User(id=ANNA, username="anna", email="anna@example.com", password_hash="x"),
                User(id=PERE, username="pere", email="pere@example.com", password_hash="x"),
                Crop(id=3, name="Tomate", fao_id="0356"),
            ]
        )
        await session.flush()
        session.add_all(
            [
                Field(id=1, user_id=ANNA, name="Hort", lat=41.6, lon=0.6, soil_type="loam"),
                Field(id=2, user_id=ANNA, name="Hort nou", lat=41.6, lon=0.6),
                Field(id=3, user_id=PERE, name="Finca", lat=41.6, lon=0.6),
            ]
        )
        await session.flush()
        session.add_all(
            [
                Zone(id=11, field_id=1, name="North", points=[]),
                Zone(id=12, field_id=1, name="South", points=[]),
                Device(id="esp32_A", field_id=1, brand="AgriTwin"),
            ]
        )
        await session.flush()
        session.add(
            FieldCrop(
                field_id=1,
                zone_id=11,
                crop_id=3,
                status="planted",
                planted_at=TODAY - timedelta(days=55),
                expected_harvest_at=TODAY + timedelta(days=55),
            )
        )
        await session.commit()
    return factory


@pytest.fixture
def flow(monkeypatch):
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    sessions = asyncio.run(create_database(engine))
    monkeypatch.setattr(auth, "AsyncSessionLocal", sessions)
    weather = FakeWeather()

    async def twin_service():
        async with sessions() as session:
            yield TwinForecastService(session=session, weather=weather)

    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_twin_forecast_service] = twin_service

    yield TestClient(app), sessions, weather

    asyncio.run(engine.dispose())


def login(username="anna"):
    token = auth.create_access_token({"sub": username})
    return {"Authorization": f"Bearer {token}"}


def add_reading(sessions, device_id, minutes_ago, soil):
    moment = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=minutes_ago)

    async def work():
        async with sessions() as session:
            session.add(
                Telemetry(device_id=device_id, timestamp=moment, soil_moisture_percent=soil)
            )
            await session.commit()

    asyncio.run(work())


def get_twin(client, field_id=1, username="anna"):
    return client.get(f"/api/v1/fields/{field_id}/twin-forecast", headers=login(username))


def test_twin_forecast_joins_crop_soil_and_weather_for_every_zone(flow):
    client, sessions, weather = flow
    add_reading(sessions, "esp32_A", minutes_ago=90, soil=40)
    add_reading(sessions, "esp32_A", minutes_ago=10, soil=60)

    response = get_twin(client)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "ok"
    assert body["simulated_data"] is False
    assert body["soil_type"] == "loam"
    assert body["soil_reading"]["soil_moisture_percent"] == 60
    assert body["soil_reading"]["device_count"] == 1
    assert weather.calls == [{"field_id": 1, "days": 4, "username": "anna"}]

    assert [day["date"] for day in body["days"]] == [
        (TODAY + timedelta(days=i)).isoformat() for i in range(4)
    ]
    assert [day["sky"] for day in body["days"]] == ["clear", "clouds", "rain", "storm"]
    assert body["days"][2]["rain_probability_percent"] == 90
    assert body["days"][0]["et0_mm"] > body["days"][2]["et0_mm"] > 0
    assert body["days"][0]["wind_speed"] == 8

    north, south = body["zones"]
    assert north["zone_name"] == "North"
    assert north["crop_name"] == "Tomate"
    assert north["crop_status"] == "planted"
    assert north["planted_at"] == (TODAY - timedelta(days=55)).isoformat()
    assert south["crop_name"] is None
    north_soil = [day["soil_moisture_percent"] for day in north["days"]]
    south_soil = [day["soil_moisture_percent"] for day in south["days"]]
    assert north_soil[0] == south_soil[0] == 60
    # A dry day, then the rain of day 2 wets the soil again.
    assert north_soil[1] < north_soil[0]
    assert north_soil[2] > north_soil[1]
    # The tomato in full growth uses more water than the bare soil.
    assert north_soil[1] < south_soil[1]
    assert north["days"][0]["kc"] > south["days"][0]["kc"]


def test_new_garden_without_device_uses_its_simulated_readings(flow):
    client, _, _ = flow

    body = get_twin(client, field_id=2).json()

    assert body["status"] == "ok"
    assert body["simulated_data"] is True
    assert 0 <= body["soil_reading"]["soil_moisture_percent"] <= 100
    # A garden without zones is shown as one zone with its name.
    assert len(body["zones"]) == 1
    assert body["zones"][0]["zone_id"] is None
    assert body["zones"][0]["zone_name"] == "Hort nou"
    assert len(body["zones"][0]["days"]) == 4


def test_without_weather_the_twin_still_shows_today(flow):
    client, sessions, weather = flow
    weather.error = WeatherDataError("Field has no location")
    add_reading(sessions, "esp32_A", minutes_ago=5, soil=48)

    body = get_twin(client).json()

    assert body["status"] == "no_weather"
    assert body["days"] == []
    for zone in body["zones"]:
        assert [day["soil_moisture_percent"] for day in zone["days"]] == [48]


def test_old_readings_are_not_used_as_the_soil_of_today(flow):
    client, sessions, _ = flow
    add_reading(sessions, "esp32_A", minutes_ago=4 * 24 * 60, soil=55)

    body = get_twin(client).json()

    assert body["status"] == "no_soil_reading"
    assert body["soil_reading"] is None
    assert len(body["days"]) == 4
    north = body["zones"][0]
    assert all(day["soil_moisture_percent"] is None for day in north["days"])
    assert all(day["kc"] > 0 for day in north["days"])


def test_twin_needs_login_and_only_shows_own_gardens(flow):
    client, _, weather = flow

    assert client.get("/api/v1/fields/1/twin-forecast").status_code == 401
    assert get_twin(client, field_id=3).status_code == 404
    assert get_twin(client, field_id=999).status_code == 404
    assert get_twin(client, field_id=0).status_code == 422
    assert weather.calls == []


@pytest.mark.parametrize(
    ("main", "sky"),
    [
        ("Clear", "clear"),
        ("Clouds", "clouds"),
        ("Drizzle", "rain"),
        ("Rain", "rain"),
        ("Thunderstorm", "storm"),
        ("Snow", "snow"),
        ("Mist", "fog"),
        ("Fog", "fog"),
        ("Tornado", "clouds"),
    ],
)
def test_weather_condition_is_grouped_for_the_scene(main, sky):
    assert sky_of(main) == sky


def test_planned_crop_counts_as_bare_soil_until_it_is_planted(flow):
    client, sessions, _ = flow
    add_reading(sessions, "esp32_A", minutes_ago=5, soil=60)

    async def plan_south():
        async with sessions() as session:
            session.add(
                FieldCrop(
                    field_id=1,
                    zone_id=12,
                    crop_id=3,
                    status="planned",
                    planted_at=TODAY + timedelta(days=2),
                )
            )
            await session.commit()

    asyncio.run(plan_south())

    south = get_twin(client).json()["zones"][1]

    assert south["crop_status"] == "planned"
    assert [day["kc"] for day in south["days"]] == [0.35, 0.35, 0.45, 0.45]
    assert date.fromisoformat(south["planted_at"]) == TODAY + timedelta(days=2)
