from dataclasses import asdict
from datetime import date, timedelta

import pytest

from services.crop_water_params import find_crop_params
from services.water_balance import (
    SOILS,
    DayWeather,
    IrrigationMode,
    IrrigationPlan,
    depletion_to_moisture,
    effective_rain,
    initial_depletion,
    simulate_zone,
    soil_params,
    total_available_water,
    water_stress_coefficient,
)

START = date(2026, 6, 1)
TOMATO = find_crop_params("Tomate", "Solanum lycopersicum")
LOAM = SOILS["loam"]


def dry_days(count: int, et0: float = 5.0) -> list[DayWeather]:
    return [DayWeather(START + timedelta(days=i), et0, 0.0) for i in range(count)]


def run(weather, plan=None, moisture=50.0, **kwargs):
    return simulate_zone(
        soil=LOAM,
        crop=TOMATO,
        initial_soil_moisture_percent=moisture,
        weather=weather,
        plan=plan,
        **kwargs,
    )


def test_soil_params_defaults_to_loam():
    assert soil_params("CLAY ").key == "clay"
    assert soil_params(None).key == "loam"
    assert soil_params("rock").key == "loam"


def test_total_available_water():
    # (0.25 - 0.12) m3/m3 * 0.7 m * 1000 = 91 mm
    assert total_available_water(LOAM, 0.7) == pytest.approx(91.0)


def test_initial_depletion_starts_from_the_real_reading():
    taw = total_available_water(LOAM, 0.7)
    assert initial_depletion(100, LOAM, 0.7) == 0.0
    assert 0 < initial_depletion(40, LOAM, 0.7) < taw
    # A soil drier than the wilting point is kept as it is: Dr goes past TAW.
    # (0.25 - 0) m3/m3 * 0.7 m * 1000 = 175 mm
    assert initial_depletion(0, LOAM, 0.7) == pytest.approx(175.0)
    assert initial_depletion(10, LOAM, 0.7) > taw


def test_a_soil_drier_than_the_wilting_point_stays_as_measured():
    # The garden of the issue: sandy soil read at 1.6 %, wilting point at 12.5 %.
    sandy = soil_params("sandy")
    result = simulate_zone(
        soil=sandy,
        crop=TOMATO,
        initial_soil_moisture_percent=1.6,
        weather=dry_days(3),
    )

    assert result.initial_soil_moisture_percent == 1.6
    assert [day.soil_moisture_percent for day in result.days] == [1.6, 1.6, 1.6]
    # Below the wilting point the crop takes no water: full stress every day.
    assert all(day.ks == 0 and day.water_stress for day in result.days)
    assert all(day.etc_mm == 0 for day in result.days)


def test_rain_brings_a_very_dry_soil_back_up():
    sandy = soil_params("sandy")
    weather = [DayWeather(START, 1.0, 6.4), DayWeather(START + timedelta(days=1), 1.0, 0.0)]
    result = simulate_zone(
        soil=sandy, crop=TOMATO, initial_soil_moisture_percent=1.6, weather=weather
    )

    assert result.days[0].soil_moisture_percent > 1.6
    assert result.days[0].water_stress


def test_auto_irrigation_refills_a_very_dry_soil_to_field_capacity():
    sandy = soil_params("sandy")
    result = simulate_zone(
        soil=sandy,
        crop=TOMATO,
        initial_soil_moisture_percent=1.6,
        weather=dry_days(1),
        plan=IrrigationPlan(mode=IrrigationMode.AUTO),
    )

    # The whole deficit, below the wilting point too, is given back on day one.
    assert result.days[0].irrigation_mm == pytest.approx(
        initial_depletion(1.6, sandy, TOMATO.root_depth_m), abs=0.01
    )
    assert not result.days[0].water_stress


def test_depletion_and_moisture_round_trip():
    depletion = initial_depletion(40, LOAM, 0.7)
    assert depletion_to_moisture(depletion, LOAM, 0.7) == pytest.approx(40.0)


def test_small_rain_evaporates():
    assert effective_rain(0.5, 5.0) == 0.0
    assert effective_rain(3.0, 5.0) == 3.0
    assert effective_rain(-1.0, 5.0) == 0.0


def test_water_stress_coefficient():
    assert water_stress_coefficient(10, taw=90, raw=36) == 1.0
    assert water_stress_coefficient(63, taw=90, raw=36) == pytest.approx(0.5)
    assert water_stress_coefficient(90, taw=90, raw=36) == 0.0
    assert water_stress_coefficient(10, taw=0, raw=0) == 0.0


def test_same_inputs_give_the_same_balance():
    weather = dry_days(10)

    first = run(weather)
    second = run(weather)

    # Two separate runs, not the same object, give the same days.
    assert second is not first
    assert asdict(second) == asdict(first)


def test_ten_days_without_irrigation_dry_the_soil_and_mark_stress():
    result = run(dry_days(10), IrrigationPlan(IrrigationMode.NONE))
    moisture = [day.soil_moisture_percent for day in result.days]

    assert len(result.days) == 10
    assert moisture == sorted(moisture, reverse=True)
    assert result.final_soil_moisture_percent < result.initial_soil_moisture_percent
    assert result.total_irrigation_mm == 0
    assert result.stress_days > 0
    assert result.first_stress_day == next(d.day for d in result.days if d.water_stress)


def test_stressed_crop_uses_less_water():
    result = run(dry_days(16, et0=6.0))
    stressed = [day for day in result.days if day.water_stress]
    assert stressed
    assert all(day.ks <= 1 for day in result.days)
    assert stressed[-1].etc_mm < result.days[0].etc_mm


def test_auto_irrigation_avoids_stress():
    result = run(dry_days(10), IrrigationPlan(IrrigationMode.AUTO))
    assert result.stress_days == 0
    assert result.total_irrigation_mm > 0


def test_forecast_rain_can_remove_the_need_to_irrigate():
    weather = dry_days(10)
    weather[2] = DayWeather(weather[2].day, 5.0, 30.0)
    weather[6] = DayWeather(weather[6].day, 5.0, 30.0)

    with_rain = run(weather, IrrigationPlan(IrrigationMode.AUTO))
    without_rain = run(weather, IrrigationPlan(IrrigationMode.AUTO), ignore_rain=True)

    assert with_rain.total_irrigation_mm == 0
    assert with_rain.stress_days == 0
    assert without_rain.total_irrigation_mm > 0
    assert with_rain.total_effective_rain_mm == 60


def test_fixed_irrigation_every_n_days():
    plan = IrrigationPlan(IrrigationMode.FIXED, amount_mm=10, every_days=3)
    result = run(dry_days(7), plan)
    assert [day.irrigation_mm for day in result.days] == [10, 0, 0, 10, 0, 0, 10]


def test_soil_never_goes_above_field_capacity_or_dries_past_wilting_point():
    weather = [DayWeather(START + timedelta(days=i), 5.0, 80.0) for i in range(3)]
    wet = run(weather, moisture=95)
    assert all(day.depletion_mm >= 0 for day in wet.days)

    dry = run(dry_days(16, et0=9.0), moisture=30)
    assert all(day.depletion_mm <= dry.total_available_water_mm for day in dry.days)


def test_young_crop_uses_the_initial_coefficient():
    result = run(dry_days(2), planted_at=START)
    assert result.days[0].kc == TOMATO.kc_ini


def test_empty_forecast_returns_no_days():
    result = run([])
    assert result.days == []
    assert result.first_stress_day is None
    assert result.final_soil_moisture_percent == result.initial_soil_moisture_percent


def test_result_has_no_growth_or_harvest_fields():
    names = set(asdict(run(dry_days(1))).keys()) | set(asdict(run(dry_days(1)).days[0]).keys())
    assert not {name for name in names if "growth" in name or "harvest" in name or "yield" in name}
