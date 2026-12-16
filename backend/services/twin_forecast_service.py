"""
Data of the 3D digital twin (#315): today and the next days of a garden.

For each zone it joins the current crop, the latest soil moisture reading and
the weather forecast, and estimates the soil moisture of the next days with the
water balance in services/twin_soil_water.py.

A garden without real devices uses its simulated readings, like the dashboard.
Without weather the twin still gets today's reading (status "no_weather").
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import Device, Field, FieldCrop, Telemetry, User, Zone
from models.twin_forecast import (
    Sky,
    TwinDay,
    TwinForecastResponse,
    TwinSoilReading,
    TwinZone,
    TwinZoneDay,
)
from models.weather import DailyForecast
from services.field_weather_service import FieldWeatherService
from services.simulated_readings_service import SimulatedReadingsService
from services.twin_soil_water import (
    CropPlan,
    DayWeather,
    forecast_soil,
    hargreaves_et0,
)
from services.weather_service import WeatherServiceError

# Today and the next three days.
FORECAST_DAYS = 3
# Older readings do not describe the soil of today.
READING_MAX_AGE = timedelta(hours=72)
# A crop of this status is drawn in the twin.
ACTIVE_CROP_STATUSES = ("planted", "planned")


class TwinFieldNotFoundError(Exception):
    pass


def _utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def sky_of(main: str) -> Sky:
    """Groups the weather condition (OpenWeather / Open-Meteo `main`) for the scene."""
    if main == "Thunderstorm":
        return "storm"
    if main in ("Rain", "Drizzle"):
        return "rain"
    if main == "Snow":
        return "snow"
    if main == "Clear":
        return "clear"
    if main in ("Fog", "Mist", "Haze", "Smoke", "Dust", "Sand", "Ash"):
        return "fog"
    return "clouds"


class TwinForecastService:
    def __init__(
        self,
        session: AsyncSession,
        weather: FieldWeatherService | None = None,
        simulated: SimulatedReadingsService | None = None,
        clock=_utc_now,
    ):
        self._db = session
        self._weather = weather or FieldWeatherService(session=session)
        self._simulated = simulated or SimulatedReadingsService(session)
        self._clock = clock

    async def get_forecast(self, field_id: int, username: str) -> TwinForecastResponse:
        field = await self._owned_field(field_id, username)
        if field is None:
            raise TwinFieldNotFoundError()

        simulated_device = await self._simulated.ensure_for_field(field.id)
        if simulated_device is not None:
            await self._db.commit()

        now = self._clock()
        reading = await self._latest_soil_reading(field.id, now)
        daily, latitude = await self._weather_days(field, username)
        today = daily[0].date if daily else now.date()
        future = [
            DayWeather(day.date, day.temp_min, day.temp_max, day.rain_mm) for day in daily[1:]
        ]
        start = reading.soil_moisture_percent if reading else None

        zones = []
        for zone, crop in await self._zones_with_crops(field):
            plan = (
                CropPlan(crop.status, crop.planted_at, crop.expected_harvest_at) if crop else None
            )
            soil_days = forecast_soil(start, today, future, latitude, field.soil_type, plan)
            zones.append(
                TwinZone(
                    zone_id=zone.id if zone else None,
                    zone_name=zone.name if zone else field.name,
                    is_virtual=zone.is_virtual if zone else True,
                    crop_id=crop.crop_id if crop else None,
                    crop_name=crop.crop.name if crop and crop.crop else None,
                    crop_status=crop.status if crop else None,
                    planted_at=crop.planted_at if crop else None,
                    expected_harvest_at=crop.expected_harvest_at if crop else None,
                    days=[
                        TwinZoneDay(
                            date=day.day,
                            soil_moisture_percent=day.soil_moisture_percent,
                            water_stress=day.water_stress,
                            kc=day.kc,
                        )
                        for day in soil_days
                    ],
                )
            )

        if not daily:
            status = "no_weather"
        elif reading is None:
            status = "no_soil_reading"
        else:
            status = "ok"
        return TwinForecastResponse(
            field_id=field.id,
            field_name=field.name,
            status=status,
            simulated_data=simulated_device is not None,
            soil_type=field.soil_type,
            soil_reading=reading,
            generated_at=now,
            days=[self._twin_day(day, latitude) for day in daily],
            zones=zones,
        )

    async def _owned_field(self, field_id: int, username: str) -> Field | None:
        result = await self._db.execute(
            select(Field).join(Field.user).where(Field.id == field_id, User.username == username)
        )
        return result.scalars().first()

    async def _latest_soil_reading(self, field_id: int, now: datetime) -> TwinSoilReading | None:
        """Average of the latest soil reading of every device of the garden."""
        latest = (
            select(Telemetry.device_id, func.max(Telemetry.timestamp).label("measured_at"))
            .join(Device, Device.id == Telemetry.device_id)
            .where(
                Device.field_id == field_id,
                Telemetry.soil_moisture_percent.is_not(None),
                Telemetry.timestamp >= now - READING_MAX_AGE,
            )
            .group_by(Telemetry.device_id)
            .subquery()
        )
        rows = (
            await self._db.execute(
                select(Telemetry.device_id, Telemetry.timestamp, Telemetry.soil_moisture_percent)
                .join(
                    latest,
                    and_(
                        Telemetry.device_id == latest.c.device_id,
                        Telemetry.timestamp == latest.c.measured_at,
                    ),
                )
                .where(Telemetry.soil_moisture_percent.is_not(None))
            )
        ).all()
        if not rows:
            return None
        values = [float(row.soil_moisture_percent) for row in rows]
        return TwinSoilReading(
            soil_moisture_percent=round(sum(values) / len(values), 1),
            measured_at=max(row.timestamp for row in rows),
            device_count=len({row.device_id for row in rows}),
        )

    async def _weather_days(self, field: Field, username: str) -> tuple[list[DailyForecast], float]:
        latitude = field.lat if field.lat is not None else 0.0
        try:
            forecast = await self._weather.get_forecast(
                field.id, units="metric", days=FORECAST_DAYS + 1, username=username
            )
        except WeatherServiceError:
            return [], latitude
        return forecast.daily[: FORECAST_DAYS + 1], forecast.location.latitude

    async def _zones_with_crops(self, field: Field) -> list[tuple[Zone | None, FieldCrop | None]]:
        zones = (
            await self._db.scalars(select(Zone).where(Zone.field_id == field.id).order_by(Zone.id))
        ).all()
        crops = (
            await self._db.scalars(
                select(FieldCrop).where(
                    FieldCrop.field_id == field.id,
                    FieldCrop.status.in_(ACTIVE_CROP_STATUSES),
                )
            )
        ).all()
        by_zone = {crop.zone_id: crop for crop in crops}
        real = [zone for zone in zones if not zone.is_virtual]
        shown = real or [zone for zone in zones if zone.is_virtual][:1]
        if not shown:
            return [(None, None)]
        return [(zone, by_zone.get(zone.id)) for zone in shown]

    @staticmethod
    def _twin_day(day: DailyForecast, latitude: float) -> TwinDay:
        return TwinDay(
            date=day.date,
            temp_min_c=day.temp_min,
            temp_max_c=day.temp_max,
            rain_mm=day.rain_mm,
            rain_probability_percent=day.rain_probability,
            sky=sky_of(day.condition.main),
            wind_speed=day.wind.speed,
            et0_mm=round(hargreaves_et0(day.temp_min, day.temp_max, latitude, day.date), 2),
        )
