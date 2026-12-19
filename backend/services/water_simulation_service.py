"""What-if water simulation of a garden.

Loads the garden of the user, its planted zones and the latest soil moisture, gets the
Open-Meteo forecast and runs the FAO-56 water balance of each zone.

The starting moisture is the average of the latest reading of every device of the
garden (devices are linked to the garden, not to a zone), so every zone starts from the
same value and then changes with its own crop. ``_starting_moisture_by_zone`` returns a
value per zone, so a device linked to a zone can be used later without changing the
rest of the simulation.

A garden without a location, without a planted zone or without a recent soil reading
returns a clear empty result: nothing is guessed.
"""

import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import Crop, Field, FieldCrop, Zone
from models.water_simulation import (
    SimulationDay,
    SkippedZone,
    SoilReadingSummary,
    WaterSimulationRequest,
    WaterSimulationResponse,
    ZoneSimulation,
)
from services.crop_water_params import find_crop_params
from services.field_geometry_service import field_geometry
from services.simulated_readings_service import SimulatedReadingsService
from services.water_balance import (
    DayWeather,
    IrrigationMode,
    IrrigationPlan,
    simulate_zone,
    soil_params,
)
from services.water_forecast_service import WaterForecastService, water_forecast_service

logger = logging.getLogger(__name__)

# A soil reading older than this is not used as the starting point.
MAX_READING_AGE = timedelta(hours=72)
FORECAST_SOURCE = "open-meteo"
FORECAST_ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0)"

LATEST_SOIL_READINGS = text(
    """
    SELECT DISTINCT ON (t.device_id)
        t.device_id, t.soil_moisture_percent, t.timestamp, d.is_simulated
    FROM telemetry t
    JOIN devices d ON d.id = t.device_id
    WHERE d.field_id = :field_id
      AND t.soil_moisture_percent IS NOT NULL
      AND t.timestamp >= :since
    ORDER BY t.device_id, t.timestamp DESC
    """
)


class FieldNotFoundError(Exception):
    """The garden does not exist or belongs to another user."""


@dataclass(frozen=True)
class PlantedZone:
    zone_id: int
    zone_name: str
    is_whole_field: bool
    points: list[dict]
    crop_id: int
    crop_name: str
    scientific_name: str | None
    aliases: list[str]
    planted_at: date | None


@dataclass(frozen=True)
class SoilReading:
    soil_moisture_percent: float
    measured_at: datetime
    device_count: int


def _utc_now() -> datetime:
    # Telemetry timestamps are stored as naive UTC.
    return datetime.now(UTC).replace(tzinfo=None)


def split_zones(rows) -> tuple[list[PlantedZone], list[SkippedZone]]:
    """Planted zones are simulated; the others are listed with the reason."""
    planted: list[PlantedZone] = []
    skipped: list[SkippedZone] = []
    for zone, assignment, crop in rows:
        if assignment is None or crop is None:
            # The empty "Whole field" zone of a garden with sections is not a real zone.
            if not zone.is_virtual:
                skipped.append(SkippedZone(zone_id=zone.id, zone_name=zone.name, reason="no_crop"))
            continue
        if assignment.status != "planted":
            skipped.append(SkippedZone(zone_id=zone.id, zone_name=zone.name, reason="not_planted"))
            continue
        planted.append(
            PlantedZone(
                zone_id=zone.id,
                zone_name=zone.name,
                is_whole_field=bool(zone.is_virtual),
                points=list(zone.points or []),
                crop_id=crop.id,
                crop_name=crop.name,
                scientific_name=crop.scientific_name,
                aliases=list(crop.aliases or []),
                planted_at=assignment.planted_at,
            )
        )
    return planted, skipped


def average_reading(rows) -> SoilReading | None:
    """
    Average of the latest reading of every device. Real data wins: when a real
    device has a reading, the readings of the simulated device are left out, as
    the simulated device is only meant for gardens without a real one.
    """
    real = [row for row in rows if not getattr(row, "is_simulated", False)]
    rows = real or list(rows)
    values = [(float(row.soil_moisture_percent), row.timestamp) for row in rows]
    if not values:
        return None
    return SoilReading(
        soil_moisture_percent=round(sum(value for value, _ in values) / len(values), 1),
        measured_at=max(moment for _, moment in values),
        device_count=len(values),
    )


def zone_area_m2(zone: PlantedZone, field: Field) -> float | None:
    """Area of a section, or of the whole garden for the "Whole field" zone."""
    try:
        if zone.is_whole_field:
            if not field.boundary:
                return None
            return field_geometry(field.boundary, field.excluded_zones)[0]
        if not zone.points:
            return None
        return field_geometry(zone.points)[0]
    except ValueError:
        return None


def irrigation_plan(request: WaterSimulationRequest) -> IrrigationPlan:
    return IrrigationPlan(
        mode=IrrigationMode(request.irrigation),
        amount_mm=request.amount_mm,
        every_days=request.every_days,
    )


def simulate_planted_zone(
    zone: PlantedZone,
    *,
    field: Field,
    starting_moisture: float,
    weather: list[DayWeather],
    request: WaterSimulationRequest,
) -> ZoneSimulation:
    crop = find_crop_params(zone.crop_name, zone.scientific_name, zone.aliases)
    balance = simulate_zone(
        soil=soil_params(field.soil_type),
        crop=crop,
        initial_soil_moisture_percent=starting_moisture,
        weather=weather,
        plan=irrigation_plan(request),
        planted_at=zone.planted_at,
        ignore_rain=request.ignore_rain,
    )
    area = zone_area_m2(zone, field)
    forecast_by_day = {day.day: day for day in weather}
    days = []
    for day in balance.days:
        forecast = forecast_by_day[day.day]
        days.append(
            SimulationDay(
                date=day.day,
                et0_mm=day.et0_mm,
                rain_mm=day.rain_mm,
                effective_rain_mm=day.effective_rain_mm,
                rain_probability_percent=forecast.rain_probability_percent,
                temperature_max_c=forecast.temperature_max_c,
                temperature_min_c=forecast.temperature_min_c,
                irrigation_mm=day.irrigation_mm,
                etc_mm=day.etc_mm,
                ks=day.ks,
                soil_moisture_percent=day.soil_moisture_percent,
                water_stress=day.water_stress,
            )
        )
    return ZoneSimulation(
        zone_id=zone.zone_id,
        zone_name=zone.zone_name,
        is_whole_field=zone.is_whole_field,
        crop_id=zone.crop_id,
        crop_name=zone.crop_name,
        generic_crop_values=crop.is_default,
        area_m2=area,
        total_available_water_mm=balance.total_available_water_mm,
        readily_available_water_mm=balance.readily_available_water_mm,
        initial_soil_moisture_percent=balance.initial_soil_moisture_percent,
        final_soil_moisture_percent=balance.final_soil_moisture_percent,
        total_irrigation_mm=balance.total_irrigation_mm,
        # 1 mm of water on 1 m2 is 1 litre.
        total_irrigation_liters=(
            round(balance.total_irrigation_mm * area, 1) if area is not None else None
        ),
        total_effective_rain_mm=balance.total_effective_rain_mm,
        stress_days=balance.stress_days,
        first_stress_date=balance.first_stress_day,
        days=days,
    )


class WaterSimulationService:
    def __init__(
        self,
        session: AsyncSession,
        forecast: WaterForecastService | None = None,
        simulated: SimulatedReadingsService | None = None,
        clock=_utc_now,
    ):
        self._db = session
        self._forecast = forecast or water_forecast_service
        self._simulated = simulated or SimulatedReadingsService(session)
        self._clock = clock

    async def _field_of_user(self, user_id: UUID, field_id: int) -> Field:
        result = await self._db.execute(
            select(Field).where(Field.id == field_id, Field.user_id == user_id)
        )
        field = result.scalar_one_or_none()
        if field is None:
            raise FieldNotFoundError(field_id)
        return field

    async def ensure_field_of_user(self, user_id: UUID, field_id: int) -> None:
        """Raise FieldNotFoundError unless the garden belongs to the user."""
        await self._field_of_user(user_id, field_id)

    async def _zones(self, field_id: int) -> tuple[list[PlantedZone], list[SkippedZone]]:
        result = await self._db.execute(
            select(Zone, FieldCrop, Crop)
            .outerjoin(FieldCrop, FieldCrop.zone_id == Zone.id)
            .outerjoin(Crop, Crop.id == FieldCrop.crop_id)
            .where(Zone.field_id == field_id)
            .order_by(Zone.id)
        )
        return split_zones(result.all())

    async def _latest_soil_reading(self, field_id: int) -> SoilReading | None:
        result = await self._db.execute(
            LATEST_SOIL_READINGS,
            {"field_id": field_id, "since": self._clock() - MAX_READING_AGE},
        )
        return average_reading(result.all())

    async def _starting_moisture_by_zone(
        self, zones: list[PlantedZone], reading: SoilReading
    ) -> dict[int, float]:
        # Devices belong to the garden, not to a zone: every zone starts from the average.
        return {zone.zone_id: reading.soil_moisture_percent for zone in zones}

    async def simulate(
        self, user_id: UUID, field_id: int, request: WaterSimulationRequest
    ) -> WaterSimulationResponse:
        field = await self._field_of_user(user_id, field_id)

        def empty(status: str, **extra) -> WaterSimulationResponse:
            return WaterSimulationResponse(
                field_id=field.id,
                field_name=field.name,
                status=status,
                soil_type=soil_params(field.soil_type).key,
                scenario=request,
                generated_at=self._clock(),
                **extra,
            )

        planted, skipped = await self._zones(field.id)
        if field.lat is None or field.lon is None:
            return empty("no_location", skipped_zones=skipped)
        if not planted:
            return empty("no_crop_zone", skipped_zones=skipped)

        # A garden without real devices uses its simulated device, like the dashboard.
        simulated_device = await self._simulated.ensure_for_field(field.id)
        if simulated_device is not None:
            await self._db.commit()

        reading = await self._latest_soil_reading(field.id)
        simulated_data = simulated_device is not None
        if reading is None:
            return empty("no_soil_reading", skipped_zones=skipped, simulated_data=simulated_data)

        # Weather errors go up to the router, which answers 503 or 502.
        weather = await self._forecast.get_days(field.lat, field.lon, request.days)
        starting = await self._starting_moisture_by_zone(planted, reading)
        zones = [
            simulate_planted_zone(
                zone,
                field=field,
                starting_moisture=starting[zone.zone_id],
                weather=weather,
                request=request,
            )
            for zone in planted
        ]
        return empty(
            "ok",
            simulated_data=simulated_data,
            soil_reading=SoilReadingSummary(
                soil_moisture_percent=reading.soil_moisture_percent,
                measured_at=reading.measured_at,
                device_count=reading.device_count,
            ),
            forecast_source=FORECAST_SOURCE,
            forecast_attribution=FORECAST_ATTRIBUTION,
            zones=zones,
            skipped_zones=skipped,
        )
