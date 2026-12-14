# Sensor wiring and soil calibration

Related work: #265, #266, #267 and #268.

## Scope

The AgriTwin board (ESP32) reads three sensors and sends them to the backend
every 5 seconds. This page explains how the sensors are wired on the
prototype, why they are powered from 3V3, how the soil sensor is calibrated and
how the result is tested.

The firmware details (upload, Bluetooth setup, Serial Monitor) are in
[`iot/firmware/README.md`](../iot/firmware/README.md).

## Sensors

| Sensor                        | Measures                     | Connection | Address | JSON field                                  |
| ----------------------------- | ---------------------------- | ---------- | ------- | ------------------------------------------- |
| AHT20                         | air temperature and humidity | I2C        | `0x38`  | `air_temperature_c`, `air_humidity_percent` |
| BH1750 (GY-302)               | light (lux)                  | I2C        | `0x23`  | `light_intensity_lux`                       |
| Capacitive Soil Moisture v1.x | soil moisture                | analog     | –       | `soil_moisture_percent`                     |

A sensor that does not answer is sent as `null`, and the Serial Monitor shows
`--` in its place.

## Wiring

| Sensor pin    | ESP32 pin | Notes                                                     |
| ------------- | --------- | --------------------------------------------------------- |
| AHT20 SDA     | GPIO 14   | `AHT_SDA_PIN` in `config.h`                               |
| AHT20 SCL     | GPIO 13   | `AHT_SCL_PIN`; not GPIO 12, it is a strapping pin         |
| BH1750 SDA    | GPIO 26   | `BH1750_SDA_PIN`                                          |
| BH1750 SCL    | GPIO 25   | `BH1750_SCL_PIN`                                          |
| BH1750 ADDR   | not wired | keeps the address `0x23`                                  |
| Soil AOUT     | GPIO 34   | `SOIL_SENSOR_PIN`; must be ADC1 (GPIO 32-39), Wi-Fi is on |
| all VCC / VIN | **3V3**   | the `+` rail of the breadboard is fed from the 3V3 pin    |
| all GND       | GND       | the `-` rail of the breadboard is fed from a GND pin      |

The AHT20 and the BH1750 are on different pins, so the firmware uses the two
I2C controllers of the ESP32. They can also share the same two pins: their
addresses are different.

### Power the sensors from 3V3

On the prototype the `+` rail was first fed from **V5**. With that power:

- the AHT20 did not answer: the air temperature and humidity were `null`;
- an I2C scan showed a wrong address (`0x0D`, later `0x09`) instead of `0x38`;
- after some wires were moved, the BH1750 stopped answering too.

With the `+` rail fed from **3V3** and every wire checked, both I2C sensors
answer on their addresses. The ESP32 pins work at 3.3 V only, and all three
sensors work at 3.3 V, so the prototype keeps everything on 3V3.

### Pin order of the AHT20

The pin order is printed on the module and changes between sellers (for
example `VIN GND SCL SDA` or `VCC SDA GND SCL`). Always wire a new module by
the printed names, never by copying the wire colours of the previous one:
VCC and GND inverted can destroy the sensor.

On a breadboard every wire must be in the **same column** as the sensor pin it
goes to. A wire one column off connects nothing.

## Soil calibration

The capacitive sensor gives a raw 12-bit value (0-4095). The value is
**higher when the soil is dry**. The firmware converts it in
`soilRawToPercent()` (`sensors.cpp`):

```text
percent = (SOIL_RAW_DRY - raw) × 100 / (SOIL_RAW_DRY - SOIL_RAW_WET)
```

The result is limited between 0 and 100. A raw value under
`SOIL_RAW_MIN_VALID` (100) means the sensor is disconnected, and the soil is
sent as `null`.

### Values measured on the prototype

Measured on 2026-12-07, sensor powered from 3V3, board `esp32_ECC9FFFE9680`.

| Reading | Where the sensor is                      | `raw`    | Constant in `config.h` |
| ------- | ---------------------------------------- | -------- | ---------------------- |
| Dry     | open air, clean and dry                  | **3060** | `SOIL_RAW_DRY = 3060`  |
| Wet     | glass of tap water, up to the white line | **998**  | `SOIL_RAW_WET = 998`   |

The old values `3000` and `1300` were placeholders.

| `raw` | Soil moisture |
| ----- | ------------- |
| 3060  | 0 %           |
| 2545  | 25 %          |
| 2029  | 50 %          |
| 1514  | 75 %          |
| 998   | 100 %         |

### How to repeat the two readings

Repeat them for every new soil sensor, and when the power of the sensor
changes.

1. Upload the firmware and open the Serial Monitor at 115200 baud. Every 5 s it
   prints a line like:

   ```text
   [SENSORS] air 24.5 | hum 53.2 | soil 0.0 (raw 3060) | light 4
   ```

   In setup mode the line is printed even without Wi-Fi. In normal mode it is
   printed only when the board is online (Wi-Fi, MQTT and time).

2. **Dry**: sensor in open air, clean and dry. Write down the average `raw` of
   5-6 lines.
3. **Wet**: put the sensor in a glass of water **up to the white line, not
   higher**: the electronics on top must stay dry. Wait 10-15 s, then write
   down the average `raw` of 5-6 lines.
4. Write the two values in `SOIL_RAW_DRY` and `SOIL_RAW_WET` in
   `iot/firmware/agritwin_esp32/config.h`. Do not change `soilRawToPercent()`.
5. Upload the firmware again and check: open air ~0 %, water ~100 %.
6. Run the tests (next section) and dry the sensor.

## Tests

### Automatic

`backend/tests/unit/test_soil_calibration.py` reads the calibration values
directly from `config.h`, so it always checks the values flashed on the board.

| Test                                                   | Checks                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `test_calibration_values_are_not_the_placeholders`     | the values are not `3000` / `1300` any more                              |
| `test_calibration_values_are_valid_adc_readings`       | dry > wet, both between `SOIL_RAW_MIN_VALID` and 4095                    |
| `test_sensor_in_open_air_reads_near_0_percent`         | raw = dry → 0 %                                                          |
| `test_sensor_in_water_reads_near_100_percent`          | raw = wet → 100 %                                                        |
| `test_value_between_dry_and_wet_follows_the_formula`   | 25 %, 50 % and 75 % follow the formula                                   |
| `test_values_outside_the_calibration_are_clamped`      | drier → 0 %, wetter → 100 %                                              |
| `test_stored_reading_has_numeric_air_values_and_light` | a real board reading is stored with numeric temperature, humidity, light |
| `test_stored_reading_in_air_has_soil_near_0`           | the reading taken in open air is stored near 0 %                         |
| `test_stored_reading_in_water_has_soil_near_100`       | the reading taken in water is stored near 100 %                          |

The Python function `soil_raw_to_percent()` in the test is a copy of
`soilRawToPercent()`: change one only together with the other.

```bash
cd backend
uv run pytest tests/unit/test_soil_calibration.py -v
```

Result on 2026-12-07: 12 passed.

### Manual

1. Reboot the board (EN button) with the Wi-Fi available.
2. In Supabase, open the `telemetry` table and filter by the board
   `device_id`.
3. The newest row must have a number in `air_temperature_c`,
   `air_humidity_percent`, `soil_moisture_percent` and `light_intensity_lux`.

## Troubleshooting

| Problem                                                | Likely cause                                        | Fix                                                         |
| ------------------------------------------------------ | --------------------------------------------------- | ----------------------------------------------------------- |
| `air --` / `hum --`, `[SENSORS] AHT not found`         | AHT20 not powered, loose wire, wire in wrong column | feed the `+` rail from 3V3, check each wire on GPIO 14 / 13 |
| `light --`, `[SENSORS] BH1750 not found`               | same, or SDA and SCL swapped                        | check GPIO 26 / 25; swapped SDA/SCL do no damage            |
| I2C scan shows a strange address (`0x0D`, `0x09`, ...) | sensor badly powered (V5) or a loose wire           | power from 3V3, unplug the USB, reseat the wires            |
| Soil always 0 % or always 100 %                        | calibration not done for this sensor or this power  | repeat the two readings                                     |
| Soil `--`                                              | AOUT disconnected or not on an ADC1 pin             | check the wire on GPIO 34                                   |
| No `[SENSORS]` lines, only `[WIFI]` errors             | normal mode and the Wi-Fi is not reachable          | switch the Wi-Fi on (iPhone: **Maximize Compatibility** ON) |

### I2C scanner

To see which I2C devices answer, upload this sketch from a new Arduino IDE
window (save it outside the repository). Before the upload, check that
**Tools → Erase All Flash Before Sketch Upload** is **Disabled**, so the saved
Wi-Fi is kept. Upload the AgriTwin firmware again when done.

```cpp
// Temporary I2C scanner for the AgriTwin board (do not commit).
#include <Wire.h>

void scanBus(int sda, int scl, const char* label) {
  Wire.end();
  Wire.begin(sda, scl);
  Serial.printf("\n[%s] SDA=%d SCL=%d -> ", label, sda, scl);
  int found = 0;
  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.printf("0x%02X ", addr);
      found++;
    }
  }
  if (found == 0) Serial.print("nothing found");
}

void setup() {
  Serial.begin(115200);
  delay(1000);
}

void loop() {
  scanBus(14, 13, "AHT pins");
  scanBus(13, 14, "AHT pins swapped");
  scanBus(26, 25, "BH1750 pins");
  Serial.println("\n----------------");
  delay(5000);
}
```

Expected result: `0x38` on the AHT pins and `0x23` on the BH1750 pins.