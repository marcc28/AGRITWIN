"""Daily ET0 and rain forecast from Open-Meteo for the soil water balance.

Open-Meteo returns the FAO-56 reference evapotranspiration (``et0_fao_evapotranspiration``)
for each day, so the backend does not have to compute it from temperature, wind and sun.
The free API is limited (non-commercial use, 10,000 calls a day), so each location is
cached for a few hours: asking several questions about one garden calls Open-Meteo once.

On a shared cloud server (Render) the free API can refuse calls that come from the
shared address. Then the request is tried once more, and if Open-Meteo is still down
the forecast comes from the backup service (OpenWeather, up to 5 days), with ET0
worked out by the Hargreaves equation (FAO-56, Eq. 52), the FAO-56 method for days
with temperatures only.

Data: Open-Meteo.com, CC BY 4.0 (or OpenWeather when it is the backup).
"""

import asyncio
import logging
import math
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

import httpx

from services.open_meteo import OPEN_METEO_URL
from services.water_balance import DayWeather
from services.weather_service import (
    DEFAULT_TIMEOUT_SECONDS,
    WeatherService,
    WeatherServiceError,
    WeatherUnavailableError,
)

logger = logging.getLogger(__name__)

OPEN_METEO_SOURCE = "open-meteo"
OPEN_METEO_ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0)"
BACKUP_SOURCE = "openweather"
BACKUP_ATTRIBUTION = "Weather data by OpenWeather"
# Wait before trying Open-Meteo a second time.
RETRY_DELAY_SECONDS = 1.0
# A forecast from the backup is kept for less time, so Open-Meteo is tried again soon.
BACKUP_CACHE_SECONDS = 30 * 60
# FAO-56: solar constant (MJ m-2 min-1) and the Hargreaves coefficient (Eq. 52).
SOLAR_CONSTANT = 0.0820
HARGREAVES_COEFFICIENT = 0.0023
MJ_TO_MM = 0.408


@dataclass(frozen=True)
class Forecast:
    days: list[DayWeather]
    source: str
    attribution: str


def extraterrestrial_radiation(latitude: float, day: date) -> float:
    """Ra in MJ m-2 day-1 (FAO-56, Eq. 21 to 25)."""
    phi = math.radians(latitude)
    day_of_year = day.timetuple().tm_yday
    inverse_distance = 1 + 0.033 * math.cos(2 * math.pi * day_of_year / 365)
    declination = 0.409 * math.sin(2 * math.pi * day_of_year / 365 - 1.39)
    # Clamped for the polar days and nights.
    sunset_angle = math.acos(max(-1.0, min(1.0, -math.tan(phi) * math.tan(declination))))
    return (
        (24 * 60 / math.pi)
        * SOLAR_CONSTANT
        * inverse_distance
        * (
            sunset_angle * math.sin(phi) * math.sin(declination)
            + math.cos(phi) * math.cos(declination) * math.sin(sunset_angle)
        )
    )


def hargreaves_et0(latitude: float, day: date, temp_min: float, temp_max: float) -> float:
    """ET0 in mm/day from the daily temperatures only (FAO-56, Eq. 52)."""
    temp_mean = (temp_min + temp_max) / 2
    radiation_mm = MJ_TO_MM * extraterrestrial_radiation(latitude, day)
    spread = max(temp_max - temp_min, 0.0)
    return max(HARGREAVES_COEFFICIENT * (temp_mean + 17.8) * math.sqrt(spread) * radiation_mm, 0.0)


def days_from_backup(latitude: float, daily: list[Any]) -> list[DayWeather]:
    """The backup daily forecast (date, min and max temperature, rain) as balance days."""
    return [
        DayWeather(
            day=item.date,
            et0_mm=round(hargreaves_et0(latitude, item.date, item.temp_min, item.temp_max), 2),
            rain_mm=item.rain_mm,
            rain_probability_percent=item.rain_probability,
            temperature_max_c=item.temp_max,
            temperature_min_c=item.temp_min,
        )
        for item in daily
    ]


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
        backup: Any | None = None,
        retry_delay: float = RETRY_DELAY_SECONDS,
    ):
        self._client = client
        self._clock = clock
        # Any service with get_forecast(latitude, longitude, units=, lang=, days=).
        self._backup = backup
        self._retry_delay = retry_delay
        self._cache: dict[tuple[float, float], tuple[float, Forecast]] = {}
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

    async def _open_meteo(self, latitude: float, longitude: float) -> list[DayWeather]:
        """Open-Meteo, tried a second time when it is busy or down."""
        try:
            return await self._fetch(latitude, longitude)
        except WeatherUnavailableError:
            logger.warning("Open-Meteo is unavailable; trying again")
            await asyncio.sleep(self._retry_delay)
            return await self._fetch(latitude, longitude)

    async def _from_backup(self, latitude: float, longitude: float) -> list[DayWeather]:
        try:
            response = await self._backup.get_forecast(
                latitude, longitude, units="metric", lang="en", days=MAX_SIMULATION_DAYS
            )
        except WeatherServiceError as exc:
            logger.warning("The backup weather service failed too: %s", exc.message)
            raise WeatherUnavailableError("No weather service is available") from exc
        days = days_from_backup(latitude, response.daily)
        if not days:
            raise WeatherUnavailableError("The backup weather service gave no days")
        return days

    async def _load(self, latitude: float, longitude: float) -> tuple[float, Forecast]:
        try:
            days = await self._open_meteo(latitude, longitude)
            forecast = Forecast(days, OPEN_METEO_SOURCE, OPEN_METEO_ATTRIBUTION)
            return self._clock() + CACHE_SECONDS, forecast
        except WeatherUnavailableError:
            if self._backup is None:
                raise
            logger.warning("Open-Meteo is still unavailable; using the backup forecast")
        days = await self._from_backup(latitude, longitude)
        forecast = Forecast(days, BACKUP_SOURCE, BACKUP_ATTRIBUTION)
        return self._clock() + BACKUP_CACHE_SECONDS, forecast

    async def get_forecast(self, latitude: float, longitude: float, days: int) -> Forecast:
        """
        Forecast of the next ``days`` days (1 to 16), starting today in local time, with
        the service that gave it. The backup gives fewer days (up to 5).
        """
        days = max(1, min(days, MAX_SIMULATION_DAYS))
        key = (round(latitude, COORDINATE_DECIMALS), round(longitude, COORDINATE_DECIMALS))
        async with self._lock:
            cached = self._cache.get(key)
            if cached is None or self._clock() >= cached[0]:
                self._cache[key] = await self._load(*key)
                cached = self._cache[key]
        forecast = cached[1]
        return Forecast(forecast.days[:days], forecast.source, forecast.attribution)

    async def get_days(self, latitude: float, longitude: float, days: int) -> list[DayWeather]:
        """Only the days of get_forecast."""
        return (await self.get_forecast(latitude, longitude, days)).days


class OpenWeatherBackup:
    """
    The OpenWeather service, made on each call: it reads its key when it is created,
    and the .env file is loaded after this module is imported.
    """

    async def get_forecast(self, *args, **kwargs):
        return await WeatherService().get_forecast(*args, **kwargs)


# One shared instance, so the cache lives as long as the backend process.
water_forecast_service = WaterForecastService(backup=OpenWeatherBackup())
