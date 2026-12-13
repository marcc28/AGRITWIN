from datetime import date

import httpx
import pytest

from services.water_forecast_service import (
    CACHE_SECONDS,
    MAX_SIMULATION_DAYS,
    WaterForecastService,
    parse_daily,
)
from services.weather_service import WeatherServiceError, WeatherUnavailableError


def daily_payload(days: int = 16, missing_from: int | None = None) -> dict:
    et0 = [3.0 + i * 0.1 for i in range(days)]
    if missing_from is not None:
        et0 = [value if i < missing_from else None for i, value in enumerate(et0)]
    return {
        "daily": {
            "time": [date(2026, 6, i + 1).isoformat() for i in range(days)],
            "et0_fao_evapotranspiration": et0,
            "precipitation_sum": [0.0 if i % 4 else 6.0 for i in range(days)],
            "precipitation_probability_max": [10 * (i % 10) for i in range(days)],
            "temperature_2m_max": [28.0] * days,
            "temperature_2m_min": [15.0] * days,
        }
    }


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def make_service(handler, clock=None):
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return WaterForecastService(client=client, clock=clock or Clock())


def test_parse_daily_reads_et0_rain_and_context():
    days = parse_daily(daily_payload(3))
    assert [day.day for day in days] == [date(2026, 6, 1), date(2026, 6, 2), date(2026, 6, 3)]
    assert days[0].et0_mm == 3.0
    assert days[0].rain_mm == 6.0
    assert days[1].rain_probability_percent == 10
    assert days[2].temperature_max_c == 28.0


def test_parse_daily_stops_at_the_first_missing_value():
    assert len(parse_daily(daily_payload(16, missing_from=12))) == 12


def test_parse_daily_without_optional_fields():
    payload = daily_payload(2)
    del payload["daily"]["temperature_2m_max"]
    assert parse_daily(payload)[0].temperature_max_c is None


@pytest.mark.asyncio
async def test_requests_the_fao_et0_for_sixteen_days():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(request.url.params)
        return httpx.Response(200, json=daily_payload())

    days = await make_service(handler).get_days(41.6176, 0.6200, 7)

    assert len(days) == 7
    assert "et0_fao_evapotranspiration" in seen["daily"]
    assert seen["forecast_days"] == str(MAX_SIMULATION_DAYS)
    assert seen["latitude"] == "41.62"


@pytest.mark.asyncio
async def test_days_are_limited_between_one_and_sixteen():
    service = make_service(lambda _request: httpx.Response(200, json=daily_payload()))
    assert len(await service.get_days(41.6, 0.6, 40)) == MAX_SIMULATION_DAYS
    assert len(await service.get_days(41.6, 0.6, 0)) == 1


@pytest.mark.asyncio
async def test_forecast_is_cached_per_location():
    calls = []
    clock = Clock()

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(200, json=daily_payload())

    service = make_service(handler, clock)
    await service.get_days(41.6176, 0.62, 5)
    await service.get_days(41.6181, 0.6204, 10)  # same place, rounded
    assert len(calls) == 1

    await service.get_days(40.0, 0.62, 5)  # another place
    assert len(calls) == 2

    clock.now += CACHE_SECONDS
    await service.get_days(41.6176, 0.62, 5)  # cache expired
    assert len(calls) == 3


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [429, 500, 503])
async def test_busy_or_down_open_meteo_is_unavailable(status):
    service = make_service(lambda _request: httpx.Response(status))
    with pytest.raises(WeatherUnavailableError):
        await service.get_days(41.6, 0.6, 5)


@pytest.mark.asyncio
async def test_network_error_is_unavailable():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down", request=request)

    with pytest.raises(WeatherUnavailableError):
        await make_service(handler).get_days(41.6, 0.6, 5)


@pytest.mark.asyncio
async def test_client_error_and_bad_payload_are_service_errors():
    with pytest.raises(WeatherServiceError):
        await make_service(lambda _r: httpx.Response(400)).get_days(41.6, 0.6, 5)
    with pytest.raises(WeatherServiceError):
        await make_service(lambda _r: httpx.Response(200, json={"x": 1})).get_days(41.6, 0.6, 5)


@pytest.mark.asyncio
async def test_without_injected_client_uses_its_own(monkeypatch):
    transport = httpx.MockTransport(lambda _r: httpx.Response(200, json=daily_payload()))
    real_client = httpx.AsyncClient

    def client_factory(*args, **kwargs):
        kwargs["transport"] = transport
        return real_client(*args, **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", client_factory)
    assert len(await WaterForecastService().get_days(41.6, 0.6, 3)) == 3
