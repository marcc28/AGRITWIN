from datetime import date, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from models.water_simulation import WaterSimulationRequest
from services.water_balance import DayWeather
from services.water_forecast_service import (
    BACKUP_ATTRIBUTION,
    BACKUP_SOURCE,
    OPEN_METEO_ATTRIBUTION,
    OPEN_METEO_SOURCE,
    Forecast,
)
from services.water_simulation_service import (
    MAX_READING_AGE,
    FieldNotFoundError,
    PlantedZone,
    WaterSimulationService,
    average_reading,
    zone_area_m2,
)
from services.weather_service import WeatherUnavailableError

NOW = datetime(2026, 6, 1, 9, 0)
USER_ID = uuid4()
# About 17 m x 11 m near Lleida.
SQUARE = [
    {"lat": 41.6176, "lon": 0.6200},
    {"lat": 41.6176, "lon": 0.6202},
    {"lat": 41.6177, "lon": 0.6202},
    {"lat": 41.6177, "lon": 0.6200},
]


class FakeResult:
    def __init__(self, scalar=None, rows=None):
        self._scalar = scalar
        self._rows = rows or []

    def scalar_one_or_none(self):
        return self._scalar

    def all(self):
        return self._rows


class FakeSession:
    def __init__(self, results):
        self._results = list(results)
        self.calls = []
        self.committed = False

    async def execute(self, statement, params=None):
        self.calls.append((statement, params))
        return self._results.pop(0)

    async def commit(self):
        self.committed = True


def make_field(**overrides):
    values = {
        "id": 3,
        "name": "Hort",
        "lat": 41.6176,
        "lon": 0.62,
        "soil_type": "loam",
        "boundary": SQUARE,
        "excluded_zones": None,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def zone_row(zone_id, name, crop_name="Tomate", status="planted", virtual=False, points=None):
    zone = SimpleNamespace(id=zone_id, name=name, is_virtual=virtual, points=points or [])
    if crop_name is None:
        return zone, None, None
    assignment = SimpleNamespace(status=status, planted_at=None)
    crop = SimpleNamespace(
        id=zone_id * 10,
        name=crop_name,
        scientific_name=None,
        aliases=["Tomato"] if crop_name == "Tomate" else [],
    )
    return zone, assignment, crop


def reading(value, minutes_ago=10, device="esp32_a", simulated=False):
    return SimpleNamespace(
        device_id=device,
        soil_moisture_percent=value,
        timestamp=NOW - timedelta(minutes=minutes_ago),
        is_simulated=simulated,
    )


def dry_forecast(days):
    return [
        DayWeather(
            day=date(2026, 6, 1) + timedelta(days=i),
            et0_mm=5.0,
            rain_mm=0.0,
            rain_probability_percent=5,
            temperature_max_c=30.0,
            temperature_min_c=17.0,
        )
        for i in range(days)
    ]


def make_service(results, simulated_device=None, forecast_days=None):
    session = FakeSession(results)
    forecast = SimpleNamespace(
        get_forecast=AsyncMock(
            side_effect=lambda _lat, _lon, days: Forecast(
                dry_forecast(forecast_days or days), OPEN_METEO_SOURCE, OPEN_METEO_ATTRIBUTION
            )
        )
    )
    simulated = SimpleNamespace(ensure_for_field=AsyncMock(return_value=simulated_device))
    service = WaterSimulationService(
        session=session, forecast=forecast, simulated=simulated, clock=lambda: NOW
    )
    return service, session, forecast, simulated


@pytest.mark.asyncio
async def test_garden_of_another_user_is_not_found():
    service, *_ = make_service([FakeResult(scalar=None)])
    with pytest.raises(FieldNotFoundError):
        await service.simulate(USER_ID, 99, WaterSimulationRequest())


@pytest.mark.asyncio
async def test_garden_without_location_is_not_simulated():
    service, _, forecast, _ = make_service(
        [FakeResult(scalar=make_field(lat=None)), FakeResult(rows=[zone_row(1, "A")])]
    )
    result = await service.simulate(USER_ID, 3, WaterSimulationRequest())
    assert result.status == "no_location"
    assert result.zones == []
    forecast.get_forecast.assert_not_called()


@pytest.mark.asyncio
async def test_garden_without_planted_zone_returns_an_empty_result():
    rows = [
        zone_row(1, "Whole field", crop_name=None, virtual=True),
        zone_row(2, "North", crop_name=None),
        zone_row(3, "South", status="planned"),
    ]
    service, _, forecast, simulated = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=rows)]
    )
    result = await service.simulate(USER_ID, 3, WaterSimulationRequest())

    assert result.status == "no_crop_zone"
    assert result.zones == []
    assert [(z.zone_name, z.reason) for z in result.skipped_zones] == [
        ("North", "no_crop"),
        ("South", "not_planted"),
    ]
    simulated.ensure_for_field.assert_not_called()
    forecast.get_forecast.assert_not_called()


@pytest.mark.asyncio
async def test_garden_without_recent_soil_reading_is_not_simulated():
    service, session, forecast, _ = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=[zone_row(1, "A")]), FakeResult()]
    )
    result = await service.simulate(USER_ID, 3, WaterSimulationRequest())

    assert result.status == "no_soil_reading"
    assert result.zones == []
    assert result.soil_reading is None
    forecast.get_forecast.assert_not_called()
    # Only readings of the last 72 hours are used.
    _, params = session.calls[-1]
    assert params == {"field_id": 3, "since": NOW - MAX_READING_AGE}


@pytest.mark.asyncio
async def test_simulates_each_planted_zone_from_the_average_reading():
    rows = [
        zone_row(1, "Whole field", crop_name=None, virtual=True),
        zone_row(2, "Tomatoes", points=SQUARE),
        zone_row(3, "Mystery", crop_name="Quinoa andina", points=[{"lat": 0, "lon": 0}]),
    ]
    readings = [reading(40.0, device="a"), reading(60.0, minutes_ago=30, device="b")]
    service, session, forecast, _ = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=rows), FakeResult(rows=readings)]
    )
    request = WaterSimulationRequest(days=10, irrigation="none")
    result = await service.simulate(USER_ID, 3, request)

    assert result.status == "ok"
    assert result.simulated_data is False
    assert session.committed is False
    assert result.soil_reading.soil_moisture_percent == 50.0
    assert result.soil_reading.device_count == 2
    assert result.soil_reading.measured_at == NOW - timedelta(minutes=10)
    assert result.forecast_source == "open-meteo"
    assert "Open-Meteo" in result.forecast_attribution
    forecast.get_forecast.assert_awaited_once_with(41.6176, 0.62, 10)

    tomato, mystery = result.zones
    assert tomato.zone_name == "Tomatoes"
    assert tomato.generic_crop_values is False
    assert len(tomato.days) == 10
    assert tomato.days[0].temperature_max_c == 30.0
    assert tomato.days[0].rain_probability_percent == 5
    assert tomato.total_irrigation_mm == 0
    assert tomato.stress_days > 0
    assert tomato.area_m2 > 100
    assert tomato.total_irrigation_liters == 0

    # Unknown crop: generic values, and an invalid zone outline gives no area.
    assert mystery.generic_crop_values is True
    assert mystery.area_m2 is None
    assert mystery.total_irrigation_liters is None


@pytest.mark.asyncio
async def test_auto_irrigation_gives_litres_for_the_zone():
    rows = [zone_row(2, "Tomatoes", points=SQUARE)]
    service, *_ = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=rows), FakeResult(rows=[reading(45.0)])]
    )
    result = await service.simulate(USER_ID, 3, WaterSimulationRequest(days=10))

    zone = result.zones[0]
    assert zone.stress_days == 0
    assert zone.total_irrigation_mm > 0
    assert zone.total_irrigation_liters == pytest.approx(
        zone.total_irrigation_mm * zone.area_m2, abs=0.1
    )


@pytest.mark.asyncio
async def test_garden_without_real_devices_uses_and_flags_simulated_data():
    rows = [zone_row(1, "Whole field", virtual=True)]
    service, session, _, simulated = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=rows), FakeResult(rows=[reading(55.0)])],
        simulated_device="sim-3",
    )
    result = await service.simulate(USER_ID, 3, WaterSimulationRequest(days=3))

    assert result.status == "ok"
    assert result.simulated_data is True
    assert session.committed is True
    simulated.ensure_for_field.assert_awaited_once_with(3)
    # The "Whole field" zone uses the garden outline for its area.
    assert result.zones[0].is_whole_field is True
    assert result.zones[0].area_m2 > 100


@pytest.mark.asyncio
async def test_weather_errors_reach_the_caller():
    service, _, forecast, _ = make_service(
        [
            FakeResult(scalar=make_field()),
            FakeResult(rows=[zone_row(1, "A")]),
            FakeResult(rows=[reading(50.0)]),
        ]
    )
    forecast.get_forecast.side_effect = WeatherUnavailableError()
    with pytest.raises(WeatherUnavailableError):
        await service.simulate(USER_ID, 3, WaterSimulationRequest())


@pytest.mark.asyncio
async def test_same_garden_and_forecast_give_the_same_result_twice():
    def results():
        return [
            FakeResult(scalar=make_field()),
            FakeResult(rows=[zone_row(2, "Tomatoes", points=SQUARE)]),
            FakeResult(rows=[reading(48.0)]),
        ]

    first, *_ = make_service(results())
    second, *_ = make_service(results())
    request = WaterSimulationRequest(days=12, irrigation="none")
    a = await first.simulate(USER_ID, 3, request)
    b = await second.simulate(USER_ID, 3, request)
    assert a.zones == b.zones


def test_average_reading_of_no_rows_is_none():
    assert average_reading([]) is None


def test_real_readings_win_over_the_simulated_device():
    # A dry real sensor must not be averaged with the simulated readings that
    # were made before the board was connected.
    result = average_reading(
        [
            reading(3.0, device="esp32_ECC9FFFE9680"),
            reading(55.0, minutes_ago=1, device="sim-3", simulated=True),
        ]
    )

    assert result.soil_moisture_percent == 3.0
    assert result.device_count == 1
    assert result.measured_at == NOW - timedelta(minutes=10)


def test_simulated_readings_are_used_without_a_real_device():
    result = average_reading([reading(55.0, device="sim-3", simulated=True)])

    assert result.soil_moisture_percent == 55.0
    assert result.device_count == 1


def test_whole_field_without_outline_has_no_area():
    zone = PlantedZone(1, "Whole field", True, [], 10, "Tomate", None, [], None)
    assert zone_area_m2(zone, make_field(boundary=None)) is None
    section = PlantedZone(2, "A", False, [], 10, "Tomate", None, [], None)
    assert zone_area_m2(section, make_field()) is None


def test_default_clock_is_naive_utc():
    from services.water_simulation_service import _utc_now

    assert _utc_now().tzinfo is None


@pytest.mark.asyncio
async def test_ensure_field_of_user():
    service, *_ = make_service([FakeResult(scalar=make_field()), FakeResult(scalar=None)])
    await service.ensure_field_of_user(USER_ID, 3)
    with pytest.raises(FieldNotFoundError):
        await service.ensure_field_of_user(USER_ID, 99)


@pytest.mark.asyncio
async def test_the_answer_credits_the_service_that_gave_the_forecast():
    rows = [zone_row(2, "Tomatoes", points=SQUARE)]
    service, _, forecast, _ = make_service(
        [FakeResult(scalar=make_field()), FakeResult(rows=rows), FakeResult(rows=[reading(40.0)])]
    )
    forecast.get_forecast.side_effect = lambda _lat, _lon, days: Forecast(
        dry_forecast(min(days, 5)), BACKUP_SOURCE, BACKUP_ATTRIBUTION
    )

    result = await service.simulate(USER_ID, 3, WaterSimulationRequest(days=10))

    assert result.forecast_source == "openweather"
    assert result.forecast_attribution == "Weather data by OpenWeather"
    assert len(result.zones[0].days) == 5
