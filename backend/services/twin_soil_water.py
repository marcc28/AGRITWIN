"""
Soil water forecast for the 3D digital twin (#315).

A simple daily water balance of the root zone, based on FAO-56:

    depletion(day) = depletion(day - 1) + ETc - effective rain

    * ET0 (reference evaporation) with the Hargreaves formula, which only needs
      the minimum and maximum temperature and the latitude;
    * ETc = Ks * Kc * ET0, where Kc depends on the crop stage and Ks lowers the
      water use when the soil is dry (water stress);
    * day 0 starts from the latest soil moisture reading of the garden.

The soil sensor gives a percentage. FIELD_CAPACITY_PERCENT is taken as a full
root zone and WILTING_POINT_PERCENT as an empty one. It is an estimate to show
the trend of the next days, not an irrigation schedule.
"""

import math
from dataclasses import dataclass
from datetime import date

FIELD_CAPACITY_PERCENT = 70.0
WILTING_POINT_PERCENT = 15.0

# Total available water of the root zone, in mm, by soil type.
TOTAL_AVAILABLE_WATER_MM = {"sandy": 50.0, "loam": 90.0, "clay": 110.0}
DEFAULT_TOTAL_AVAILABLE_WATER_MM = 80.0

# FAO-56 "p": share of the available water a crop uses without stress.
STRESS_FREE_FRACTION = 0.5

# Light rain stays on the leaves and evaporates; the rest mostly infiltrates.
RAIN_LOST_MM = 1.0
RAIN_INFILTRATION = 0.8

KC_BARE_SOIL = 0.35
KC_INITIAL = 0.45
KC_MID = 1.05
KC_LATE = 0.8
# A crop without planting date is drawn adult, so it uses water like one.
KC_UNKNOWN_STAGE = 1.0
DEFAULT_CYCLE_DAYS = 100

SOLAR_CONSTANT = 0.0820  # MJ m-2 min-1
MJ_TO_MM = 0.408


@dataclass(frozen=True)
class DayWeather:
    day: date
    temp_min_c: float
    temp_max_c: float
    rain_mm: float


@dataclass(frozen=True)
class CropPlan:
    status: str | None = None
    planted_at: date | None = None
    expected_harvest_at: date | None = None


@dataclass(frozen=True)
class SoilDay:
    day: date
    soil_moisture_percent: float | None
    water_stress: float | None
    kc: float


def extraterrestrial_radiation(latitude: float, day: date) -> float:
    """Daily solar radiation at the top of the atmosphere, MJ/m2 (FAO-56 eq. 21)."""
    phi = math.radians(max(-89.9, min(89.9, latitude)))
    day_of_year = day.timetuple().tm_yday
    distance = 1 + 0.033 * math.cos(2 * math.pi * day_of_year / 365)
    declination = 0.409 * math.sin(2 * math.pi * day_of_year / 365 - 1.39)
    cos_sunset = max(-1.0, min(1.0, -math.tan(phi) * math.tan(declination)))
    sunset = math.acos(cos_sunset)
    return (
        24
        * 60
        / math.pi
        * SOLAR_CONSTANT
        * distance
        * (
            sunset * math.sin(phi) * math.sin(declination)
            + math.cos(phi) * math.cos(declination) * math.sin(sunset)
        )
    )


def hargreaves_et0(temp_min_c: float, temp_max_c: float, latitude: float, day: date) -> float:
    """Reference evapotranspiration in mm/day."""
    low, high = sorted((temp_min_c, temp_max_c))
    mean = (low + high) / 2
    radiation_mm = MJ_TO_MM * extraterrestrial_radiation(latitude, day)
    return max(0.0, 0.0023 * (mean + 17.8) * math.sqrt(high - low) * radiation_mm)


def effective_rain(rain_mm: float) -> float:
    return max(0.0, rain_mm - RAIN_LOST_MM) * RAIN_INFILTRATION


def total_available_water(soil_type: str | None) -> float:
    key = (soil_type or "").strip().lower()
    return TOTAL_AVAILABLE_WATER_MM.get(key, DEFAULT_TOTAL_AVAILABLE_WATER_MM)


def crop_coefficient(crop: CropPlan | None, day: date) -> float:
    """Kc of the zone on a day, from the calendar stage of its crop."""
    if crop is None or crop.status not in ("planted", "planned"):
        return KC_BARE_SOIL
    if crop.planted_at is None:
        return KC_UNKNOWN_STAGE if crop.status == "planted" else KC_BARE_SOIL
    if day < crop.planted_at:
        return KC_BARE_SOIL
    harvest = crop.expected_harvest_at
    cycle = (harvest - crop.planted_at).days if harvest else 0
    if cycle <= 0:
        cycle = DEFAULT_CYCLE_DAYS
    progress = (day - crop.planted_at).days / cycle
    if progress < 0.15:
        return KC_INITIAL
    if progress < 0.45:
        return KC_INITIAL + (KC_MID - KC_INITIAL) * (progress - 0.15) / 0.3
    if progress < 0.8:
        return KC_MID
    if progress < 1:
        return KC_MID + (KC_LATE - KC_MID) * (progress - 0.8) / 0.2
    return KC_LATE


def percent_to_depletion(percent: float, taw: float) -> float:
    span = FIELD_CAPACITY_PERCENT - WILTING_POINT_PERCENT
    share = (FIELD_CAPACITY_PERCENT - percent) / span
    return max(0.0, min(1.0, share)) * taw


def depletion_to_percent(depletion: float, taw: float) -> float:
    span = FIELD_CAPACITY_PERCENT - WILTING_POINT_PERCENT
    return FIELD_CAPACITY_PERCENT - span * depletion / taw


def water_stress(depletion: float, taw: float) -> float:
    """0 = no stress, 1 = the crop cannot take any more water (1 - Ks)."""
    readily_available = STRESS_FREE_FRACTION * taw
    if depletion <= readily_available:
        return 0.0
    return min(1.0, (depletion - readily_available) / (taw - readily_available))


def forecast_soil(
    start_percent: float | None,
    today: date,
    days: list[DayWeather],
    latitude: float,
    soil_type: str | None,
    crop: CropPlan | None,
) -> list[SoilDay]:
    """
    Soil moisture of one zone for today and every following forecast day.

    `days` are the forecast days after today. Without a reading only Kc is given.
    """
    taw = total_available_water(soil_type)
    kc_today = round(crop_coefficient(crop, today), 2)
    if start_percent is None:
        return [SoilDay(today, None, None, kc_today)] + [
            SoilDay(weather.day, None, None, round(crop_coefficient(crop, weather.day), 2))
            for weather in days
        ]

    depletion = percent_to_depletion(start_percent, taw)
    result = [
        SoilDay(today, round(start_percent, 1), round(water_stress(depletion, taw), 2), kc_today)
    ]
    for weather in days:
        kc = crop_coefficient(crop, weather.day)
        et0 = hargreaves_et0(weather.temp_min_c, weather.temp_max_c, latitude, weather.day)
        crop_water = (1 - water_stress(depletion, taw)) * kc * et0
        depletion = max(0.0, min(taw, depletion + crop_water - effective_rain(weather.rain_mm)))
        result.append(
            SoilDay(
                weather.day,
                round(depletion_to_percent(depletion, taw), 1),
                round(water_stress(depletion, taw), 2),
                round(kc, 2),
            )
        )
    return result
