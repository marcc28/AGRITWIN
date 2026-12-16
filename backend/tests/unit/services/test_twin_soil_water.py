"""Tests for the soil water forecast of the 3D digital twin (#315)."""

from datetime import date, timedelta

import pytest

from services.twin_soil_water import (
    DEFAULT_TOTAL_AVAILABLE_WATER_MM,
    FIELD_CAPACITY_PERCENT,
    KC_BARE_SOIL,
    KC_INITIAL,
    KC_LATE,
    KC_MID,
    KC_UNKNOWN_STAGE,
    WILTING_POINT_PERCENT,
    CropPlan,
    DayWeather,
    crop_coefficient,
    depletion_to_percent,
    effective_rain,
    extraterrestrial_radiation,
    forecast_soil,
    hargreaves_et0,
    percent_to_depletion,
    total_available_water,
    water_stress,
)

TODAY = date(2026, 7, 15)
LLEIDA = 41.6
TOMATO = CropPlan("planted", date(2026, 5, 21), date(2026, 9, 8))


def week(temp_min=18.0, temp_max=32.0, rain=0.0, days=3):
    return [
        DayWeather(TODAY + timedelta(days=i + 1), temp_min, temp_max, rain) for i in range(days)
    ]


def test_extraterrestrial_radiation_matches_the_fao_example():
    # FAO-56, example 8: 20 degrees south on 3 September -> 32.2 MJ/m2/day.
    assert extraterrestrial_radiation(-20, date(2026, 9, 3)) == pytest.approx(32.2, abs=0.2)
    # More sun in summer than in winter in Lleida, and never negative at the pole.
    assert extraterrestrial_radiation(LLEIDA, date(2026, 6, 21)) > extraterrestrial_radiation(
        LLEIDA, date(2026, 12, 21)
    )
    assert extraterrestrial_radiation(90, date(2026, 12, 21)) == pytest.approx(0, abs=1e-6)


def test_hargreaves_evaporation_grows_with_heat_and_never_goes_negative():
    hot = hargreaves_et0(20, 35, LLEIDA, TODAY)
    mild = hargreaves_et0(12, 22, LLEIDA, TODAY)
    assert 5 < hot < 9
    assert 0 < mild < hot
    assert hargreaves_et0(35, 20, LLEIDA, TODAY) == pytest.approx(hot)
    assert hargreaves_et0(-30, -25, LLEIDA, date(2026, 1, 15)) == 0


def test_light_rain_does_not_reach_the_roots():
    assert effective_rain(0) == 0
    assert effective_rain(0.8) == 0
    assert effective_rain(6) == pytest.approx(4)


def test_total_available_water_depends_on_the_soil_type():
    assert total_available_water("sandy") < total_available_water("loam")
    assert total_available_water("loam") < total_available_water("clay")
    assert total_available_water(" Loam ") == total_available_water("loam")
    assert total_available_water(None) == DEFAULT_TOTAL_AVAILABLE_WATER_MM
    assert total_available_water("rock") == DEFAULT_TOTAL_AVAILABLE_WATER_MM


def test_crop_coefficient_follows_the_calendar_stage():
    planted = TOMATO.planted_at
    cycle = (TOMATO.expected_harvest_at - planted).days
    at = lambda share: crop_coefficient(TOMATO, planted + timedelta(days=round(cycle * share)))  # noqa: E731
    assert at(0.05) == KC_INITIAL
    assert KC_INITIAL < at(0.3) < KC_MID
    assert at(0.6) == KC_MID
    assert KC_LATE < at(0.9) < KC_MID
    assert at(1.2) == KC_LATE
    assert crop_coefficient(TOMATO, planted - timedelta(days=1)) == KC_BARE_SOIL


def test_crop_coefficient_of_zones_without_a_dated_crop():
    assert crop_coefficient(None, TODAY) == KC_BARE_SOIL
    assert crop_coefficient(CropPlan("harvested", date(2026, 1, 1)), TODAY) == KC_BARE_SOIL
    assert crop_coefficient(CropPlan("planted"), TODAY) == KC_UNKNOWN_STAGE
    assert crop_coefficient(CropPlan("planned"), TODAY) == KC_BARE_SOIL
    future = CropPlan("planned", TODAY + timedelta(days=2))
    assert crop_coefficient(future, TODAY) == KC_BARE_SOIL
    assert crop_coefficient(future, TODAY + timedelta(days=2)) == KC_INITIAL
    # Without a harvest date a typical cycle is used.
    assert crop_coefficient(CropPlan("planted", TODAY - timedelta(days=60)), TODAY) == KC_MID


def test_sensor_percent_and_depletion_are_converted_both_ways():
    taw = 90
    assert percent_to_depletion(FIELD_CAPACITY_PERCENT, taw) == 0
    assert percent_to_depletion(95, taw) == 0
    assert percent_to_depletion(WILTING_POINT_PERCENT, taw) == taw
    assert percent_to_depletion(2, taw) == taw
    assert depletion_to_percent(percent_to_depletion(42.5, taw), taw) == pytest.approx(42.5)


def test_water_stress_starts_when_half_of_the_water_is_used():
    assert water_stress(0, 90) == 0
    assert water_stress(45, 90) == 0
    assert water_stress(67.5, 90) == pytest.approx(0.5)
    assert water_stress(90, 90) == 1


def test_hot_dry_days_dry_the_soil_day_after_day():
    days = forecast_soil(60, TODAY, week(), LLEIDA, "loam", TOMATO)
    assert [day.day for day in days] == [TODAY + timedelta(days=i) for i in range(4)]
    moisture = [day.soil_moisture_percent for day in days]
    assert moisture[0] == 60
    assert moisture == sorted(moisture, reverse=True)
    assert moisture[-1] < 55
    assert days[0].kc == KC_MID


def test_heavy_rain_wets_the_soil_up_to_field_capacity():
    days = forecast_soil(30, TODAY, week(14, 20, rain=40), LLEIDA, "loam", TOMATO)
    moisture = [day.soil_moisture_percent for day in days]
    assert moisture[1] > moisture[0]
    assert max(moisture) <= FIELD_CAPACITY_PERCENT


def test_bare_soil_dries_slower_than_a_crop_and_sand_faster_than_clay():
    crop = forecast_soil(60, TODAY, week(), LLEIDA, "loam", TOMATO)[-1]
    bare = forecast_soil(60, TODAY, week(), LLEIDA, "loam", None)[-1]
    sandy = forecast_soil(60, TODAY, week(), LLEIDA, "sandy", TOMATO)[-1]
    clay = forecast_soil(60, TODAY, week(), LLEIDA, "clay", TOMATO)[-1]
    assert bare.soil_moisture_percent > crop.soil_moisture_percent
    assert sandy.soil_moisture_percent < clay.soil_moisture_percent


def test_dry_soil_shows_water_stress_and_a_stressed_crop_uses_less_water():
    days = forecast_soil(24, TODAY, week(), LLEIDA, "loam", TOMATO)
    assert days[0].water_stress > 0.5
    assert all(day.water_stress >= days[0].water_stress for day in days)
    assert days[-1].soil_moisture_percent >= WILTING_POINT_PERCENT
    wet_loss = (
        60 - forecast_soil(60, TODAY, week(days=1), LLEIDA, "loam", TOMATO)[1].soil_moisture_percent
    )
    dry_loss = 24 - days[1].soil_moisture_percent
    assert dry_loss < wet_loss


def test_without_a_reading_only_the_crop_coefficient_is_given():
    days = forecast_soil(None, TODAY, week(), LLEIDA, "loam", TOMATO)
    assert len(days) == 4
    assert all(day.soil_moisture_percent is None and day.water_stress is None for day in days)
    assert all(day.kc == KC_MID for day in days)
