# Simulated data without a device

Related work: #285, #286, #287, #288 and #289.

## Why

A new user can try the whole app, AI included, before buying an AgriTwin board.
A garden with no board shows simulated readings. The first real board removes
them, so real and simulated data are never mixed.

## Rules

- A garden with **no device** gets **one** simulated device and its readings.
- A garden with a **real device** never gets a simulated one.
- The **first real device** registered in the garden deletes the simulated
  device, all its readings and the AI work made from them.
- A **second real device** deletes nothing.

## When simulated readings are created

| Moment                                            | What happens                                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| A garden is created (`POST /api/v1/fields`)       | The simulated device `sim-field-<field id>` is created with the last 8 hours of readings.               |
| The dashboard is opened (`GET /api/v1/dashboard`) | If the garden has no device, the simulated device is created. The readings missing until now are added. |

There is no background job: the backend can sleep on Render. Every time the
dashboard of the garden is opened, the readings missing since the last one are
added ("top-up"), up to 48 readings. Gardens created before this feature get
their simulated device the first time their dashboard is opened.

If the user deletes the only real board of a garden, the garden has no device
again, so it shows simulated readings again the next time the dashboard is
opened.

### The simulated device

| Column           | Value                                                   |
| ---------------- | ------------------------------------------------------- |
| `id`             | `sim-field-<field id>` (one per garden)                 |
| `field_id`       | The garden                                              |
| `brand`          | `AgriTwin Simulator`                                    |
| `serial_number`  | Empty                                                   |
| `battery_status` | `false`: it never sends MQTT messages, so it is offline |
| `is_simulated`   | `true`                                                  |

The simulated device is hidden in the app: it is not in the device list, it is
not counted in `device_count` or `devices_online`, and the device API cannot
edit or delete it (`404`).

### The readings

They are stored in the normal `telemetry` table, so the dashboard reads them
like real ones.

| Setting      | Value                                            |
| ------------ | ------------------------------------------------ |
| Interval     | One reading every 10 minutes                     |
| History      | The last 48 readings (8 hours)                   |
| Old readings | Simulated readings older than 2 days are deleted |
| Time         | UTC, like the readings that arrive by MQTT       |

The values follow a day and an irrigation cycle. The local solar time of the
garden comes from its longitude (15 degrees = 1 hour):

| Sensor          | Behaviour                                                        |
| --------------- | ---------------------------------------------------------------- |
| Air temperature | About 12–24 °C, coldest around 03:00, warmest around 15:00       |
| Air humidity    | The opposite of the temperature, between 30 % and 95 %           |
| Light           | 0 lux between 20:00 and 06:00, maximum around 13:00 (60,000 lux) |
| Soil moisture   | Goes from 70 % to 35 % and is "watered" again every 72 hours     |

A small noise is added with a hash, not with `random`: the same garden and time
always give the same value. This makes the tests simple.

## When simulated readings are deleted

| Moment                                                                       | What is deleted                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The **first real device** is registered (`POST /api/v1/fields/{id}/devices`) | The simulated device, all its readings, and the pending AI tasks and notices of the garden |
| Every top-up                                                                 | Simulated readings older than 2 days                                                       |

Registering the first real device happens in **one transaction**: the real
device is inserted, then the simulated data is deleted. If the registration
fails (for example `409`, board already registered), nothing is deleted.

When the first real device arrives:

| Data                                | Result                                                            |
| ----------------------------------- | ----------------------------------------------------------------- |
| Simulated device and its readings   | Deleted                                                           |
| AI tasks and notices not completed  | Deleted, because they come from simulated data                    |
| AI tasks already completed          | Kept (history of the work done)                                   |
| Tasks created or edited by the user | Kept                                                              |
| `fields.ai_checked_at`              | Set to `NULL`: the AI reviews the garden again with the real data |

## AI

The AI reads the simulated readings like real ones, so the user can try the
AI tasks and notices before buying a board. Those tasks are deleted when the
first board is connected (see above).

Because every garden without a board has a simulated device, the AI review
(Calendar and cron) also runs for these gardens. This means more calls to
Gemini.

## What the user sees

The texts are in `i18n/locales/{ca,es,en,it}.json` under `simulatedData`.

| Where                              | Text (English)                                                                                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create field, devices step         | If you do not connect a board now, the field will show simulated data so you can try the app. When you connect a board, the simulated data and the AI advice based on it will be deleted and replaced with real data. |
| Home, devices card                 | No board yet: you are seeing simulated data.                                                                                                                                                                          |
| Field screen, devices section      | Until you connect a board, this field shows simulated data so you can try the app.                                                                                                                                    |
| Field screen, sensor card          | "Simulated data" badge and: Connect a board to see the real readings of your field.                                                                                                                                   |
| Sensor data screen                 | "Simulated data" subtitle, a notice that the readings are simulated and will be deleted, and the footnote "Simulated readings: the field has no board connected yet."                                                 |
| Add device flow, before connecting | This field uses simulated data. When you connect the board, the simulated data and the AI advice based on it will be deleted and replaced with real data.                                                             |
| Add device flow, success screen    | From now on you will see the real data from your board.                                                                                                                                                               |

The notice in the Calendar and tasks screen is part of the tasks work.

## API

| Endpoint                  | Field            | Meaning                                                      |
| ------------------------- | ---------------- | ------------------------------------------------------------ |
| `GET /api/v1/fields`      | `simulated_data` | `true` while the garden has no real device                   |
| `GET /api/v1/fields/{id}` | `simulated_data` | Same. `devices` and `device_count` include only real devices |
| `GET /api/v1/dashboard`   | `simulated`      | `true` when the readings come from the simulated device      |

While a garden has `simulated_data = true`, its AI tasks and notices are based
on simulated data.

## Files

| File                                                                          | Role                                                                                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `backend/services/simulated_readings_service.py`                              | Creates, tops up and removes the simulated device and its readings                                            |
| `backend/api/v1/fields.py`                                                    | Creates the simulated data with the garden, removes it with the first real device, hides the simulated device |
| `backend/services/dashboard_service.py`                                       | Tops up the readings when the dashboard is opened, returns `simulated`                                        |
| `backend/db/schema.py`                                                        | `Device.is_simulated`                                                                                         |
| `agritwin-app/src/services/api.ts`                                            | Reads `simulated` and `simulated_data`                                                                        |
| `agritwin-app/src/components/SensorCard.tsx`, `SensorModal.tsx`               | Simulated data badge, notice and footnote                                                                     |
| `agritwin-app/src/app/create-field.tsx`, `field-detail.tsx`, `add-device.tsx` | Notices on the screens                                                                                        |
| `agritwin-app/src/components/FieldDevicesCard.tsx`                            | Home devices card                                                                                             |
| `agritwin-app/src/components/device-setup/*`                                  | Notice before connecting and on the success screen                                                            |

## Database

Run `backend/migrations/20261126_simulated_devices.sql` in Supabase **before**
deploying the backend. It adds `devices.is_simulated` (`BOOLEAN NOT NULL
DEFAULT FALSE`). Without the column the field queries fail. It is safe to run
it more than once, and the old backend keeps working with it.

## Tests

```sh
cd backend
uv run pytest tests/unit/services/test_simulated_readings_service.py tests/unit/router/test_simulated_readings_flow.py

cd ../agritwin-app
npx jest __tests__/unit/services/api-fields.test.ts __tests__/unit/components/SensorCard.test.tsx \
  __tests__/unit/components/SensorModal.test.tsx __tests__/unit/app/create-field.test.tsx
```

`test_simulated_readings_flow.py` calls the real routes with a login token and
an in-memory SQLite database. It covers the three cases of #288: a garden with
no device, the first device deleting the simulated readings, and a second
device leaving the real readings in place.

### Verified execution: 2026-11-27

| Suite                        | Result            |
| ---------------------------- | ----------------- |
| Simulated readings (backend) | 35 tests passed   |
| Whole backend                | 999 tests passed  |
| Whole frontend               | 1179 tests passed |

The flow was also tested by hand on an Android phone with the local backend:
a new garden shows simulated data and the notices on every screen.

## How to test it by hand

1. Run the migration in Supabase.
2. Create a garden without a board. The devices step shows the notice.
3. Open the garden: the sensor card shows the "Simulated data" badge and the
   readings of the last 8 hours. In the database there is a device
   `sim-field-<id>` with `is_simulated = true`.
4. Add a real board. The flow shows the notice before connecting.
5. After the board is saved, the simulated device and its readings are gone and
   the garden shows only the board.