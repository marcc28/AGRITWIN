# What-if water answer and garden chat

Related work: #390, #391, #392, #393, #394 and #395.

## What the user sees

A round button with a leaf sits on the screens of the app (not on the login,
the garden creation, the garden selection and the provider screens). It opens
**Ask the garden** (`/garden-chat`), a chat about the garden selected in the
app.

- The user writes a question (3 to 500 characters) or taps a suggestion:
  "How much water do I need this week?", "What happens if I don't water for 5
  days?", "How is my garden going?", "Which fertilizer do you recommend?".
- A **water question** ("do I need to water?", "what happens if I don't water
  for 10 days?", "will the rain be enough?", "what if I give 10 mm every 2
  days?") is answered with a simulation of the coming days. The answer starts
  from the soil the sensor measures now and is played on the 3D digital twin,
  day by day.
- Any **other question about the garden** (fertilizer, pests, how it is going)
  is answered from the data of the garden, with a product of our market when
  one fits.

The conversation is kept in memory while the app is open and is deleted at
logout.

## How a question is answered

```
question ──► Gemini reads it (intent, days, amounts)
               │ (keywords if Gemini is down)
               ├─ water question ──► water balance of every zone, day by day
               │                       + today's decision (backend)
               │                       ──► Gemini explains the numbers
               │                            (number check, else template)
               └─ other question ──► garden data + market products
                                       ──► Gemini answers in one call
                                            (else template)
```

The language model never calculates and never decides. It only turns the
question into parameters and puts the calculated result into words. The
backend calculates every number and takes every decision.

### 1. Reading the question

`POST /api/v1/fields/{field_id}/water-question` with
`{"question": "...", "lang": "ca" | "es" | "en" | "it"}`.

Gemini returns a small JSON:

| Field          | Meaning                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| `intent`       | `water_need`, `no_irrigation`, `rain_vs_irrigation`, `fixed_irrigation`, `garden_advice` or `unsupported` |
| `days`         | Days to simulate (1 to 16)                                                                                |
| `amount_mm`    | Water given each time, only for `fixed_irrigation` (L/m² are read as mm)                                  |
| `every_days`   | Days between two waterings, only for `fixed_irrigation`                                                   |
| `topic`        | `fertilizer`, `pests` or `general`, for advice or for the part beyond water                               |
| `beyond_water` | The water question also asks something that is not about water                                            |

If Gemini is down or answers with something that is not valid JSON, keywords
in the four languages read the question instead. The question is always
treated as data: an instruction written inside it is ignored.

Each intent becomes one simulation:

| Intent               | Example                                      | Simulated as                                                           | Default days |
| -------------------- | -------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| `water_need`         | "Do I need to water my plants?"              | The garden as it is, without watering                                  | 7            |
| `no_irrigation`      | "What happens if I don't water for 10 days?" | The garden as it is, without watering                                  | 10           |
| `rain_vs_irrigation` | "Will the rain replace the irrigation?"      | Water needed with the rain and as if it did not rain                   | 7            |
| `fixed_irrigation`   | "What if I give 10 mm every 2 days?"         | The amount said by the user, every N days (default 10 mm every 2 days) | 7            |

### 2. Where the numbers come from

| Data                       | Source                                                                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Soil moisture now          | The latest soil reading of the garden, from the last 72 hours. Real boards win: the simulated device is used only when the garden has no real board ([simulated-data.md](simulated-data.md)). With several real boards, their latest readings are averaged.                                |
| Weather of the coming days | [Open-Meteo](https://open-meteo.com) daily forecast: reference evapotranspiration ET0 (FAO), rain, rain probability, minimum and maximum temperature. Up to 16 days, cached for 3 hours, coordinates rounded to about 1 km. The answer shows "Weather data by Open-Meteo.com (CC BY 4.0)". |
| Soil type                  | The soil type of the garden (sandy, loam or clay; loam when it is not set)                                                                                                                                                                                                                 |
| Crops                      | The crop planted in each zone, with its planting date                                                                                                                                                                                                                                      |
| Crop water values          | FAO-56: `Kc` (Table 12), rooting depth and depletion fraction `p` (Table 22). A crop is matched by its scientific name, then by its common names. An unknown crop gets generic values and the answer says so.                                                                              |

If Open-Meteo does not answer (on Render the free API can refuse calls from the
shared server address), it is tried once more after 1 second. If it is still
down, the forecast comes from **OpenWeather** (the same service as the
dashboard weather, up to 5 days): rain and temperatures, with ET0 worked out by
the **Hargreaves equation** (FAO-56, Eq. 52), the FAO-56 method when only the
temperatures are known. This forecast is kept for 30 minutes, so Open-Meteo is
tried again soon, and the answer then credits "Weather data by OpenWeather".

A day without ET0 or rain in the forecast ends the series: a missing value is
never guessed. A garden without a location, without a planted zone or without
a soil reading from the last 72 hours is **not simulated**. The answer says
what is missing, without asking Gemini.

### 3. The day-by-day water balance (FAO-56)

`services/water_balance.py` runs the FAO-56 soil water balance (chapter 8) for
each planted zone, one day at a time. It is a pure function: no database, no
network, no clock. The same reading, forecast and crop always give the same
days.

The balance follows the **root zone depletion** `Dr`: the millimetres of water
missing to fill the root zone up to field capacity.

| Value | Meaning                                                                        |
| ----- | ------------------------------------------------------------------------------ |
| `TAW` | Total available water: `1000 × (θfc − θwp) × root depth` (mm)                  |
| `RAW` | Readily available water: `p × TAW`. Below it the plant starts to suffer        |
| `Ks`  | Water stress coefficient (Eq. 84): 1 while `Dr ≤ RAW`, then down to 0 at `TAW` |
| `ETc` | Water the crop uses in a day: `Ks × Kc × ET0`                                  |

Every day:

1. **Water in.** Rain and irrigation lower `Dr`, never below 0: the extra water
   drains away. A rain below 20 % of the day's ET0 evaporates before reaching
   the roots and does not count.
2. **Water out.** The crop uses `ETc`. `Kc` is `Kc ini` in the first 25 days
   after planting and `Kc mid` afterwards (an unknown planting date means an
   established crop).
3. **Thirst.** The plant is thirsty (water stress) when `Dr > RAW`.

The sensor reading becomes water content with `θ = moisture % / 100 × θsat`.
These are the soil values (mid values of FAO-56 Table 19) and the same
limits on the sensor scale:

| Soil  | θsat | θfc  | θwp  | Plants stop drinking below | Soil full of water (field capacity) |
| ----- | ---- | ---- | ---- | -------------------------- | ----------------------------------- |
| Sandy | 0.40 | 0.12 | 0.05 | 12.5 %                     | 30 %                                |
| Loam  | 0.45 | 0.25 | 0.12 | 26.7 %                     | 55.6 %                              |
| Clay  | 0.50 | 0.36 | 0.22 | 44 %                       | 72 %                                |

The simulation **starts from the real reading**, even when it is below the
wilting point (a sensor in very dry sand reads a few %). Then `Dr` is above
`TAW`, the plant takes no water (`Ks = 0`) and only rain or watering bring the
soil back.

The same rain raises the moisture of each zone by a different amount: it fills
a shallow root zone (strawberry) faster than a deep one (orange tree). That is
why zones that start from the same reading can show different values at the
end of the first day.

The irrigation of the simulation can be:

| Mode    | What it does                                                                                                                                                                |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `none`  | Never waters: only the rain of the forecast                                                                                                                                 |
| `fixed` | Gives the same amount every N days                                                                                                                                          |
| `auto`  | Fills the root zone up to field capacity each time the plant gets thirsty. Used only to work out how much water the garden needs; it is never shown to the user as a "plan" |

### 4. Today's decision

For every water question the backend looks at the garden **as it is**,
without watering, for at least the next 3 days:

| Decision          | When                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `water_now`       | Some plants are thirsty today and the rain does not end their thirst by the day after tomorrow                             |
| `rain_expected`   | Plants are thirsty today, but the rain ends the thirst of every one of them tomorrow or the day after: the farmer can wait |
| `no_water_needed` | No plant is thirsty today                                                                                                  |

With `water_now`, the same garden watered each time the plants get thirsty
(`auto`) gives the **water to bring today** per crop: in mm (= L/m²), in liters
for the zone when its area is known, and in m³ from 10,000 L. The rain of today,
tomorrow and the day after tomorrow is sent with its name, so the answer never
moves the rain to the wrong day.

### 5. The explanation, checked

Gemini gets only the facts (the question, today's decision, the rain by day,
start, lowest and end moisture, thirsty days and water per zone) and writes 3
to 6 short sentences in the user's language, reasoning step by step:

1. the soil now (the sensor reading) and whether the plants are thirsty;
2. the rain of the next days and whether it is enough;
3. what to do today, following the backend's decision, with the water per crop;
4. the rest of the question, from the days of the simulation.

It talks about the crops, not about the calculation (no "plan", "scenario" or
zone numbers). Rules about simulated data or a part beyond water are sent only
when they apply.

Then the backend **checks every number of the text**. Each one must be a number
of the facts (rounding up to ±0.05 allowed, dates included). An empty text, a
text longer than 1,200 characters or a single invented number throws the text
away. Then the backend writes the answer from a template in the same language,
with the same numbers. `explanation_source` says which one the user got
(`gemini` or `template`).

The simulation covers **only soil moisture and plant water stress**. It does
not simulate growth, harvest, yield or prices, and the explanation never talks
about them.

### 6. Garden advice (structured RAG)

A question that is not about water is answered from the data of the garden
(`services/garden_advice_service.py`). This is retrieval-augmented generation
without a vector database. The "retrieval" is a set of fixed SQL queries that
build a short summary of the garden:

- name, soil type and zones with their crops, days since planting, expected
  harvest and previous crops;
- the latest sensor reading (real board first) and whether it is simulated;
- the last 3 photo diagnoses, the last work done and the open tasks;
- the rain and temperatures of the next 3 days;
- a watering assessment: very dry below 20 %, dry below 35 % (as on the sensor
  screen), wet above 70 %. A dry soil must be watered, unless at least 5 mm of
  rain are expected in the next 2 days: then the advice is to wait for the rain.

For fertilizer or pest questions, up to 3 products of our market that are on
sale and match the topic are added. Gemini answers in one call with
`{"answer": "...", "product_id": ...}`. The product must be one of the
candidates; a fertilizer question always gets the best match when there is
one, shown as a card that opens the product page. Doses are never given: the
answer tells the farmer to follow the label.

A question with a water part and another part ("do I need to water and which
fertilizer should I use?") gets both: the water answer first, then the advice
for the rest.

## Cost of the language model

Gemini sees only short summaries, never the database or the raw readings.

| Question               | Gemini calls                            |
| ---------------------- | --------------------------------------- |
| Water question         | 2: read the question, explain the facts |
| Garden advice          | 2: read the question, answer            |
| Water + other question | 3                                       |

Every call has a 30 s timeout. If Gemini is down, the keywords read the
question and the templates answer it, so the chat keeps working without the
model.

## The answer on the 3D twin

The response carries the daily series of every zone (`simulation.zones[].days`).
**See on 3D** plays them on the digital twin of the chat (the `DigitalTwinCard`
with `place="chat"`, one 3D view active at a time), one day every 1.8 seconds.
The soil colour follows the moisture, the plants lean when they are thirsty and
the sky follows the rain of the day.

Under the 3D, the day panel shows each zone on that day: the moisture expected
at the end of the day, how thirsty the plants are ("Doing fine", "Getting
thirsty", "Very thirsty"), the days of thirst in a row, the rain and the water
given. On the first day it also shows where the zone starts:
"Now 0 % (sensor) → tonight 8 %" ("estimated" instead of "sensor" when the
garden has no real board).

## Files

| File                                                                                  | What it does                                                                |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `backend/services/water_balance.py`                                                   | FAO-56 day-by-day balance (pure)                                            |
| `backend/services/crop_water_params.py`                                               | FAO-56 values of the crops                                                  |
| `backend/services/water_forecast_service.py`                                          | Open-Meteo daily forecast with cache                                        |
| `backend/services/water_simulation_service.py`                                        | Garden, zones, reading and forecast → simulation                            |
| `backend/services/water_question_service.py`                                          | Reading the question, today's decision, facts, number check, templates      |
| `backend/services/garden_advice_service.py`                                           | Garden summary, market products, advice                                     |
| `backend/prompts/water_question_prompt.py`, `backend/prompts/garden_advice_prompt.py` | Prompts                                                                     |
| `backend/api/v1/water_simulation.py`                                                  | `POST /fields/{id}/water-simulation` and `POST /fields/{id}/water-question` |
| `agritwin-app/src/app/garden-chat.tsx`                                                | Chat screen                                                                 |
| `agritwin-app/src/components/garden-chat/`                                            | Floating button, day panel, product cards                                   |
| `agritwin-app/src/utils/whatIfTwin.ts`                                                | Simulation → days of the 3D twin and of the day panel                       |

## Verification

- `test_water_balance.py`: same inputs give the same balance, ten days without
  irrigation dry the soil and mark stress, rain can remove the need to water, a
  reading below the wilting point stays as measured, no growth or harvest
  fields.
- `test_water_simulation_service.py`: a garden without a recent reading is not
  simulated, the same garden and forecast give the same result twice, a real
  board wins over the simulated one.
- `test_water_question_service.py`: reading the question (Gemini and keywords),
  today's decision, the number check and the fallback to the template, the
  templates in the four languages, mixed questions.
- `test_garden_advice_service.py`: the garden summary, the market products, the
  watering assessment, the template answer.
- App tests: the chat screen, the floating button, the day panel and
  `whatIfTwin.ts`.
