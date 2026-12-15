"""
Tests for issue #267: the air sensor and the calibrated soil reading.

The firmware converts the raw soil value with soilRawToPercent() in
iot/firmware/agritwin_esp32/sensors.cpp:

    percent = (SOIL_RAW_DRY - raw) * 100 / (SOIL_RAW_DRY - SOIL_RAW_WET)

clamped between 0 and 100. The calibration values are read directly from
config.h, so these tests always check the values that are flashed on the board.

The second part checks that one reading sent by the real board is stored with
a numeric air temperature, a numeric air humidity, the soil moisture and the light.
"""

import re
from pathlib import Path
from unittest.mock import MagicMock

import pytest

import db.database as db_module

PROJECT_ROOT = Path(__file__).resolve().parents[3]
CONFIG_H = PROJECT_ROOT / "iot" / "firmware" / "agritwin_esp32" / "config.h"


def read_config_constant(name: str) -> int:
    """Returns the value of 'constexpr int <name> = <value>;' in config.h."""
    match = re.search(rf"constexpr\s+int\s+{name}\s*=\s*(-?\d+)\s*;", CONFIG_H.read_text())
    assert match, f"{name} not found in {CONFIG_H}"
    return int(match.group(1))


SOIL_RAW_DRY = read_config_constant("SOIL_RAW_DRY")
SOIL_RAW_WET = read_config_constant("SOIL_RAW_WET")
SOIL_RAW_MIN_VALID = read_config_constant("SOIL_RAW_MIN_VALID")


def soil_raw_to_percent(raw: int) -> float:
    """Python copy of soilRawToPercent() in sensors.cpp (do not change one without the other)."""
    span = SOIL_RAW_DRY - SOIL_RAW_WET
    percent = (SOIL_RAW_DRY - raw) * 100.0 / span
    return min(max(percent, 0.0), 100.0)


# 1. CALIBRATION VALUES IN config.h


def test_calibration_values_are_not_the_placeholders():
    """The placeholders 3000 / 1300 must be replaced by the measured values."""
    assert (SOIL_RAW_DRY, SOIL_RAW_WET) != (3000, 1300)


def test_calibration_values_are_valid_adc_readings():
    """Dry is higher than wet (capacitive sensor) and both fit the 12-bit ADC."""
    assert 0 < SOIL_RAW_WET < SOIL_RAW_DRY <= 4095
    assert SOIL_RAW_WET >= SOIL_RAW_MIN_VALID


# 2. RAW VALUE -> MOISTURE PERCENT


def test_sensor_in_open_air_reads_near_0_percent():
    assert soil_raw_to_percent(SOIL_RAW_DRY) == pytest.approx(0.0, abs=0.01)


def test_sensor_in_water_reads_near_100_percent():
    assert soil_raw_to_percent(SOIL_RAW_WET) == pytest.approx(100.0, abs=0.01)


@pytest.mark.parametrize("fraction", [0.25, 0.5, 0.75])
def test_value_between_dry_and_wet_follows_the_formula(fraction):
    """A raw value between the two follows (DRY - raw) * 100 / (DRY - WET)."""
    raw = round(SOIL_RAW_DRY - fraction * (SOIL_RAW_DRY - SOIL_RAW_WET))
    expected = (SOIL_RAW_DRY - raw) * 100 / (SOIL_RAW_DRY - SOIL_RAW_WET)
    assert soil_raw_to_percent(raw) == pytest.approx(expected)
    assert soil_raw_to_percent(raw) == pytest.approx(fraction * 100, abs=0.1)


def test_values_outside_the_calibration_are_clamped():
    """Drier than the air reading -> 0 %, wetter than the water reading -> 100 %."""
    assert soil_raw_to_percent(SOIL_RAW_DRY + 200) == 0.0
    assert soil_raw_to_percent(SOIL_RAW_WET - 200) == 100.0


# 3. ONE STORED READING FROM THE REAL BOARD

# Payloads copied from the Serial Monitor of board esp32_ECC9FFFE9680 on 2026-12-07
BOARD_READING_IN_AIR = {
    "device_id": "esp32_ECC9FFFE9680",
    "timestamp": "2026-12-07T18:15:34Z",
    "sensors": {
        "air_temperature_c": 24.48,
        "air_humidity_percent": 53.43,
        "soil_moisture_percent": 0.00,
        "light_intensity_lux": 4.17,
    },
}

BOARD_READING_IN_WATER = {
    "device_id": "esp32_ECC9FFFE9680",
    "timestamp": "2026-12-07T18:19:19Z",
    "sensors": {
        "air_temperature_c": 24.18,
        "air_humidity_percent": 54.16,
        "soil_moisture_percent": 100.00,
        "light_intensity_lux": 4.17,
    },
}


def save_and_get_inserted_row(monkeypatch, payload: dict) -> dict:
    """Runs save_telemetry with a mocked Supabase and returns the inserted row."""
    mock_sb = MagicMock()
    monkeypatch.setattr(db_module, "supabase", mock_sb)

    db_module.save_telemetry(payload)

    mock_sb.table.assert_called_once_with("telemetry")
    return mock_sb.table.return_value.insert.call_args.args[0]


@pytest.mark.parametrize("payload", [BOARD_READING_IN_AIR, BOARD_READING_IN_WATER])
def test_stored_reading_has_numeric_air_values_and_light(monkeypatch, payload):
    """The AHT is mounted: temperature and humidity are numbers, not null, and light is kept."""
    row = save_and_get_inserted_row(monkeypatch, payload)

    assert row["device_id"] == "esp32_ECC9FFFE9680"
    for column in ("air_temperature_c", "air_humidity_percent", "light_intensity_lux"):
        assert isinstance(row[column], (int, float)), f"{column} is not a number"


def test_stored_reading_in_air_has_soil_near_0(monkeypatch):
    row = save_and_get_inserted_row(monkeypatch, BOARD_READING_IN_AIR)
    assert row["soil_moisture_percent"] == pytest.approx(0.0, abs=5.0)


def test_stored_reading_in_water_has_soil_near_100(monkeypatch):
    row = save_and_get_inserted_row(monkeypatch, BOARD_READING_IN_WATER)
    assert row["soil_moisture_percent"] == pytest.approx(100.0, abs=5.0)
