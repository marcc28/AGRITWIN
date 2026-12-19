"""Request and response of the garden water simulation (what-if)."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

IrrigationModeName = Literal["none", "auto", "fixed"]

# "ok": the zones were simulated.
# The others are a clear empty result: nothing is guessed.
SimulationStatus = Literal["ok", "no_location", "no_crop_zone", "no_soil_reading"]

# Why a zone of the garden is not in the result.
SkipReason = Literal["no_crop", "not_planted"]


class WaterSimulationRequest(BaseModel):
    days: int = Field(default=7, ge=1, le=16, description="Forecast days to simulate (1-16).")
    irrigation: IrrigationModeName = Field(
        default="auto",
        description=(
            "none: never irrigate. auto: irrigate only when the crop would be short of "
            "water. fixed: amount_mm every every_days days."
        ),
    )
    amount_mm: float = Field(default=0.0, ge=0, le=100, description="Used with 'fixed'.")
    every_days: int = Field(default=1, ge=1, le=16, description="Used with 'fixed'.")
    ignore_rain: bool = Field(
        default=False,
        description="Simulate as if the forecast rain did not fall.",
    )


class SoilReadingSummary(BaseModel):
    soil_moisture_percent: float
    measured_at: datetime
    device_count: int


class SimulationDay(BaseModel):
    date: date
    et0_mm: float
    rain_mm: float
    effective_rain_mm: float
    rain_probability_percent: float | None = None
    temperature_max_c: float | None = None
    temperature_min_c: float | None = None
    irrigation_mm: float
    etc_mm: float
    ks: float
    soil_moisture_percent: float
    water_stress: bool


class ZoneSimulation(BaseModel):
    zone_id: int
    zone_name: str
    is_whole_field: bool
    crop_id: int
    crop_name: str
    # True when the crop is not in the FAO-56 table and generic values were used.
    generic_crop_values: bool
    area_m2: float | None
    total_available_water_mm: float
    readily_available_water_mm: float
    initial_soil_moisture_percent: float
    final_soil_moisture_percent: float
    total_irrigation_mm: float
    # Litres for the whole zone: mm x m2. None when the zone area is unknown.
    total_irrigation_liters: float | None
    total_effective_rain_mm: float
    stress_days: int
    first_stress_date: date | None
    days: list[SimulationDay]


class SkippedZone(BaseModel):
    zone_id: int
    zone_name: str
    reason: SkipReason


class WaterSimulationResponse(BaseModel):
    field_id: int
    field_name: str
    status: SimulationStatus
    # True when the starting moisture comes from the garden's simulated device.
    simulated_data: bool = False
    soil_type: str
    scenario: WaterSimulationRequest
    soil_reading: SoilReadingSummary | None = None
    forecast_source: str | None = None
    forecast_attribution: str | None = None
    generated_at: datetime
    zones: list[ZoneSimulation] = []
    skipped_zones: list[SkippedZone] = []
