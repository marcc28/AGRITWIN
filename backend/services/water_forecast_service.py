"""Daily ET0 and rain forecast from Open-Meteo for the soil water balance.

Open-Meteo returns the FAO-56 reference evapotranspiration (``et0_fao_evapotranspiration``)
for each day, so the backend does not have to compute it from temperature, wind and sun.
The free API is limited (non-commercial use, 10,000 calls a day), so each location is
cached for a few hours: asking several questions about one garden calls Open-Meteo once.

Data: Open-Meteo.com, CC BY 4.0.
"""

import asyncio
import logging
import time
from collections.abc import Callable
from datetime import date
from typing import Any

import httpx

from services.open_meteo import OPEN_METEO_URL
from services.water_balance import DayWeather
from services.weather_service import (
    DEFAULT_TIMEOUT_SECONDS,
    WeatherServiceError,
    WeatherUnavailableError,
)

logger = logging.getLogger(__name__)

MAX_SIMULATION_DAYS = 16  # longest forecast offered by Open-Meteo
CACHE_SECONDS = 3 * 60 * 60
# Rounding the coordinates to ~1 km lets nearby gardens share one cached forecast.
COORDINATE_DECIMALS = 2
DAILY_FIELDS = (
    "et0_fao_evapotranspiration,precipitation_sum,precipitation_probability_max,"
    "temperature_2m_max,temperature_2m_min"
)


def _number(values: list[Any] | None, index: int) -> float | None:
    if not values or index >= len(values) or values[index] is None:
        return None
    return float(values[index])


def parse_daily(payload: Any) -> list[DayWeather]:
    """Read the daily block. The series stops at the first day without ET0 or rain.

    A missing value is never guessed: the simulation simply has fewer days.
    """
    daily = payload["daily"]
    days: list[DayWeather] = []
    for index, raw_day in enumerate(daily["time"]):
        et0 = _number(daily.get("et0_fao_evapotranspiration"), index)
        rain = _number(daily.get("precipitation_sum"), index)
        if et0 is None or rain is None:
            break
        days.append(
            DayWeather(
                day=date.fromisoformat(raw_day),
                et0_mm=et0,
                rain_mm=rain,
                rain_probability_percent=_number(daily.get("precipitation_probability_max"), index),
                temperature_max_c=_number(daily.get("temperature_2m_max"), index),
                temperature_min_c=_number(daily.get("temperature_2m_min"), index),
            )
        )
    return days


class WaterForecastService:
    """Fetch and cache up to 16 days of ET0 and rain for a location."""

    def __init__(
        self,
        client: httpx.AsyncClient | None = None,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._client = client
        self._clock = clock
        self._cache: dict[tuple[float, float], tuple[float, list[DayWeather]]] = {}
        self._lock = asyncio.Lock()

    async def _fetch(self, latitude: float, longitude: float) -> list[DayWeather]:
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "daily": DAILY_FIELDS,
            "forecast_days": MAX_SIMULATION_DAYS,
            "timezone": "auto",
            "precipitation_unit": "mm",
        }

        async def perform(client: httpx.AsyncClient) -> list[DayWeather]:
            try:
                response = await client.get(OPEN_METEO_URL, params=params)
            except httpx.HTTPError as exc:
                raise WeatherUnavailableError("Open-Meteo is unavailable") from exc
            if response.status_code == 429 or response.status_code >= 500:
                raise WeatherUnavailableError("Open-Meteo is unavailable")
            if response.status_code >= 400:
                raise WeatherServiceError(f"Open-Meteo error (HTTP {response.status_code})")
            try:
                return parse_daily(response.json())
            except (KeyError, TypeError, ValueError) as exc:
                logger.exception("Unexpected Open-Meteo daily response")
                raise WeatherServiceError("Unexpected Open-Meteo response") from exc

        if self._client is not None:
            return await perform(self._client)
        async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT_SECONDS) as client:
            return await perform(client)

    async def get_days(self, latitude: float, longitude: float, days: int) -> list[DayWeather]:
        """Forecast of the next ``days`` days (1 to 16), starting today in local time."""
        days = max(1, min(days, MAX_SIMULATION_DAYS))
        key = (round(latitude, COORDINATE_DECIMALS), round(longitude, COORDINATE_DECIMALS))
        async with self._lock:
            cached = self._cache.get(key)
            if cached is None or self._clock() >= cached[0]:
                forecast = await self._fetch(*key)
                self._cache[key] = (self._clock() + CACHE_SECONDS, forecast)
                cached = self._cache[key]
        return cached[1][:days]


# One shared instance, so the cache lives as long as the backend process.
water_forecast_service = WaterForecastService()
