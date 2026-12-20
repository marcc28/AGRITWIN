"""Day-by-day soil water balance of one crop zone (FAO-56, chapter 8).

This module is pure: no database, no network, no clock. The same inputs always give
the same result, so the numbers that Gemini explains and the 3D view plays can be
tested and reproduced.

The balance tracks the root zone depletion ``Dr`` (mm of water missing to reach field
capacity). Each day:

1. Effective rain and irrigation refill the root zone (``Dr`` goes down, never below 0;
   the extra water drains away).
2. The crop uses ``ETc = Ks * Kc * ET0`` (``Dr`` goes up, never above ``TAW``; a soil
   read below the wilting point starts above ``TAW`` and the crop takes no water).
3. The crop is short of water when ``Dr`` is above the readily available water ``RAW``.

Only soil moisture and plant water stress are simulated. Growth and harvest are not.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from services.crop_water_params import CropWaterParams, crop_coefficient

# FAO-56: a rain below 20% of the day's ET0 evaporates before reaching the roots.
MIN_EFFECTIVE_RAIN_RATIO = 0.2


@dataclass(frozen=True)
class SoilParams:
    """Volumetric water content (m3/m3) at saturation, field capacity and wilting point."""

    key: str
    theta_sat: float
    theta_fc: float
    theta_wp: float


# Mid values of FAO-56 Table 19 for the three soil types of the app.
SOILS: dict[str, SoilParams] = {
    "sandy": SoilParams("sandy", theta_sat=0.40, theta_fc=0.12, theta_wp=0.05),
    "loam": SoilParams("loam", theta_sat=0.45, theta_fc=0.25, theta_wp=0.12),
    "clay": SoilParams("clay", theta_sat=0.50, theta_fc=0.36, theta_wp=0.22),
}
DEFAULT_SOIL = "loam"


def soil_params(soil_type: str | None) -> SoilParams:
    """Parameters of the garden's soil type; loam when it is not set."""
    return SOILS.get((soil_type or "").strip().lower(), SOILS[DEFAULT_SOIL])


class IrrigationMode(StrEnum):
    NONE = "none"  # never irrigate
    AUTO = "auto"  # refill to field capacity when the crop starts to be short of water
    FIXED = "fixed"  # the same amount every N days


@dataclass(frozen=True)
class IrrigationPlan:
    mode: IrrigationMode = IrrigationMode.NONE
    amount_mm: float = 0.0
    every_days: int = 1


@dataclass(frozen=True)
class DayWeather:
    """One forecast day. Only ET0 and rain enter the balance; the rest is context."""

    day: date
    et0_mm: float
    rain_mm: float
    rain_probability_percent: float | None = None
    temperature_max_c: float | None = None
    temperature_min_c: float | None = None


@dataclass(frozen=True)
class DayBalance:
    day: date
    et0_mm: float
    rain_mm: float
    effective_rain_mm: float
    irrigation_mm: float
    kc: float
    ks: float
    etc_mm: float
    depletion_mm: float
    soil_moisture_percent: float
    water_stress: bool


@dataclass(frozen=True)
class ZoneBalance:
    total_available_water_mm: float
    readily_available_water_mm: float
    initial_soil_moisture_percent: float
    days: list[DayBalance]
    total_irrigation_mm: float
    total_effective_rain_mm: float
    stress_days: int
    first_stress_day: date | None
    final_soil_moisture_percent: float


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def moisture_to_theta(soil_moisture_percent: float, soil: SoilParams) -> float:
    """Sensor percent to volumetric water content.

    The soil sensor is calibrated between dry air (0%) and water (100%), so 100% is
    read as a saturated soil.
    """
    return _clamp(soil_moisture_percent, 0.0, 100.0) / 100.0 * soil.theta_sat


def theta_to_moisture(theta: float, soil: SoilParams) -> float:
    """Volumetric water content back to the sensor percent scale."""
    return _clamp(theta / soil.theta_sat * 100.0, 0.0, 100.0)


def total_available_water(soil: SoilParams, root_depth_m: float) -> float:
    """TAW in mm: water held between field capacity and wilting point in the root zone."""
    return 1000.0 * (soil.theta_fc - soil.theta_wp) * root_depth_m


def initial_depletion(soil_moisture_percent: float, soil: SoilParams, root_depth_m: float) -> float:
    """
    Dr at the start, from the latest soil reading.

    A real soil can be drier than the wilting point (a sensor in very dry sand reads
    a few %): the reading is kept as it is, so Dr can be above TAW. The crop then
    takes no water (Ks = 0) and only rain or irrigation can bring the soil back.
    """
    theta = moisture_to_theta(soil_moisture_percent, soil)
    return max(1000.0 * (soil.theta_fc - theta) * root_depth_m, 0.0)


def depletion_to_moisture(depletion_mm: float, soil: SoilParams, root_depth_m: float) -> float:
    """Dr back to the sensor percent scale, so the result can be compared with readings."""
    theta = soil.theta_fc - depletion_mm / (1000.0 * root_depth_m)
    return theta_to_moisture(theta, soil)


def effective_rain(rain_mm: float, et0_mm: float) -> float:
    rain = max(rain_mm, 0.0)
    if rain < MIN_EFFECTIVE_RAIN_RATIO * max(et0_mm, 0.0):
        return 0.0
    return rain


def water_stress_coefficient(depletion_mm: float, taw: float, raw: float) -> float:
    """Ks (FAO-56 Eq. 84): 1 while Dr <= RAW, then falls linearly to 0 at TAW."""
    if depletion_mm <= raw:
        return 1.0
    if taw <= raw:
        return 0.0
    return _clamp((taw - depletion_mm) / (taw - raw), 0.0, 1.0)


def _irrigation_for_day(
    plan: IrrigationPlan,
    index: int,
    depletion_mm: float,
    raw: float,
    rain_mm: float,
    expected_use_mm: float,
) -> float:
    if plan.mode == IrrigationMode.AUTO:
        # Refill to field capacity on the day the crop would otherwise be short of water.
        after_rain = max(depletion_mm - rain_mm, 0.0)
        return after_rain if after_rain + expected_use_mm > raw else 0.0
    if plan.mode == IrrigationMode.FIXED:
        every = max(plan.every_days, 1)
        return max(plan.amount_mm, 0.0) if index % every == 0 else 0.0
    return 0.0


def simulate_zone(
    *,
    soil: SoilParams,
    crop: CropWaterParams,
    initial_soil_moisture_percent: float,
    weather: list[DayWeather],
    plan: IrrigationPlan | None = None,
    planted_at: date | None = None,
    ignore_rain: bool = False,
) -> ZoneBalance:
    """Run the water balance of one zone over the given forecast days."""
    plan = plan or IrrigationPlan()
    root_depth = crop.root_depth_m
    taw = total_available_water(soil, root_depth)
    raw = crop.depletion_fraction * taw
    depletion = initial_depletion(initial_soil_moisture_percent, soil, root_depth)

    days: list[DayBalance] = []
    for index, forecast in enumerate(weather):
        et0 = max(forecast.et0_mm, 0.0)
        rain_mm = 0.0 if ignore_rain else max(forecast.rain_mm, 0.0)
        rain = effective_rain(rain_mm, et0)
        days_since_planting = (forecast.day - planted_at).days if planted_at else None
        kc = crop_coefficient(crop, days_since_planting)
        irrigation = _irrigation_for_day(plan, index, depletion, raw, rain, kc * et0)

        # 1. Water in: anything above field capacity drains away.
        depletion = max(depletion - rain - irrigation, 0.0)

        # 2. Water out: the crop uses less water when it is short of it, and none
        # below the wilting point, so the soil never dries past it by itself.
        ks = water_stress_coefficient(depletion, taw, raw)
        etc = ks * kc * et0
        depletion = min(depletion + etc, max(taw, depletion))

        days.append(
            DayBalance(
                day=forecast.day,
                et0_mm=round(et0, 2),
                rain_mm=round(rain_mm, 2),
                effective_rain_mm=round(rain, 2),
                irrigation_mm=round(irrigation, 2),
                kc=kc,
                ks=round(ks, 3),
                etc_mm=round(etc, 2),
                depletion_mm=round(depletion, 2),
                soil_moisture_percent=round(depletion_to_moisture(depletion, soil, root_depth), 1),
                water_stress=depletion > raw,
            )
        )

    stress = [day for day in days if day.water_stress]
    initial_moisture = depletion_to_moisture(
        initial_depletion(initial_soil_moisture_percent, soil, root_depth), soil, root_depth
    )
    return ZoneBalance(
        total_available_water_mm=round(taw, 2),
        readily_available_water_mm=round(raw, 2),
        initial_soil_moisture_percent=round(initial_moisture, 1),
        days=days,
        total_irrigation_mm=round(sum(day.irrigation_mm for day in days), 2),
        total_effective_rain_mm=round(sum(day.effective_rain_mm for day in days), 2),
        stress_days=len(stress),
        first_stress_day=stress[0].day if stress else None,
        final_soil_moisture_percent=(
            days[-1].soil_moisture_percent if days else round(initial_moisture, 1)
        ),
    )
