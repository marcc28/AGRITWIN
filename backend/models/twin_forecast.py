from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

TwinStatus = Literal["ok", "no_weather", "no_soil_reading"]
Sky = Literal["clear", "clouds", "rain", "storm", "snow", "fog"]


class TwinSoilReading(BaseModel):
    soil_moisture_percent: float
    measured_at: datetime
    device_count: int


class TwinDay(BaseModel):
    date: date
    temp_min_c: float
    temp_max_c: float
    rain_mm: float
    rain_probability_percent: float
    sky: Sky
    # m/s, makes the plants of the 3D twin sway.
    wind_speed: float | None = None
    et0_mm: float


class TwinZoneDay(BaseModel):
    date: date
    soil_moisture_percent: float | None = None
    # 0 = no water stress, 1 = the crop cannot take any more water.
    water_stress: float | None = None
    kc: float


class TwinZone(BaseModel):
    zone_id: int | None = None
    zone_name: str
    is_virtual: bool
    crop_id: int | None = None
    crop_name: str | None = None
    crop_status: str | None = None
    planted_at: date | None = None
    expected_harvest_at: date | None = None
    days: list[TwinZoneDay]


class TwinForecastResponse(BaseModel):
    field_id: int
    field_name: str
    status: TwinStatus
    simulated_data: bool
    soil_type: str | None = None
    soil_reading: TwinSoilReading | None = None
    generated_at: datetime
    # Today first, then the next forecast days. Empty without weather.
    days: list[TwinDay]
    zones: list[TwinZone]
