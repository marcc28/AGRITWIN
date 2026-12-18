"""Garden advice of the garden chat: answers from the user's own data (#393)."""

import json
from datetime import date, datetime, timedelta
from uuid import UUID

import pytest
from sqlalchemy import update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from db.schema import (
    Base,
    ConteMercat,
    Crop,
    Device,
    Field,
    FieldCrop,
    GardenTask,
    PlantDiagnosisRecord,
    Telemetry,
    User,
    Zone,
)
from prompts.garden_advice_prompt import build_advice_prompt
from services.garden_advice_service import (
    MAX_DIAGNOSES,
    MAX_PRODUCTS,
    GardenAdviceService,
    assess,
    parse_advice,
    soil_state,
    template_advice,
    topic_of,
    watering_advice,
)
from services.water_balance import DayWeather

OWNER = UUID("00000000-0000-0000-0000-000000000001")
TODAY = date(2026, 6, 10)
FERTILIZER_ID = UUID("aaaaaaaa-0000-0000-0000-000000000001")
COMPOST_ID = UUID("aaaaaaaa-0000-0000-0000-000000000002")
HIDDEN_ID = UUID("aaaaaaaa-0000-0000-0000-000000000003")
EMPTY_ID = UUID("aaaaaaaa-0000-0000-0000-000000000004")
NEEM_ID = UUID("aaaaaaaa-0000-0000-0000-000000000005")


@pytest.fixture
async def db():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        session.add(User(id=OWNER, username="peppe", email="p@example.com", password_hash="x"))
        session.add_all(
            [
                Field(id=1, user_id=OWNER, name="Hort Nord", soil_type="loam"),
                Field(id=2, user_id=OWNER, name="Buit"),
                Field(id=3, user_id=OWNER, name="Tot l'hort"),
                Crop(id=1, name="Tomàquet", category="Hortalissa"),
                Crop(id=2, name="Maduixa", category="Fruita"),
            ]
        )
        await session.flush()
        session.add_all(
            [
                Zone(id=11, field_id=1, name="Nord", points=[]),
                Zone(id=12, field_id=1, name="Sud", points=[]),
                Zone(id=13, field_id=1, name="Camí", points=[]),
                Zone(id=31, field_id=3, name="Whole", points=[], is_virtual=True),
                Zone(id=21, field_id=2, name="Whole", points=[], is_virtual=True),
                Device(id="real-1", field_id=1, battery_status=True, is_simulated=False),
                Device(id="sim-1", field_id=3, battery_status=True, is_simulated=True),
            ]
        )
        await session.flush()
        session.add_all(
            [
                FieldCrop(
                    field_id=1,
                    zone_id=11,
                    crop_id=1,
                    status="planted",
                    planted_at=TODAY - timedelta(days=55),
                    expected_harvest_at=TODAY + timedelta(days=30),
                    historical_crops=[{"crop_name": "Ceba"}, {"crop_name": ""}],
                ),
                FieldCrop(field_id=1, zone_id=12, crop_id=2, status="planted"),
                FieldCrop(field_id=3, zone_id=31, crop_id=2, status="planted"),
                Telemetry(
                    device_id="real-1",
                    timestamp=datetime(2026, 6, 8, 9),
                    soil_moisture_percent=40,
                    air_temperature_c=18,
                ),
                Telemetry(
                    device_id="real-1",
                    timestamp=datetime(2026, 6, 9, 9),
                    soil_moisture_percent=34.25,
                    air_temperature_c=22.5,
                    air_humidity_percent=61,
                    light_intensity_lux=12000,
                ),
                Telemetry(
                    device_id="sim-1",
                    timestamp=datetime(2026, 6, 9, 9),
                    soil_moisture_percent=50,
                    air_temperature_c=20,
                ),
            ]
        )
        for day in range(MAX_DIAGNOSES + 1):
            session.add(
                PlantDiagnosisRecord(
                    field_id=1,
                    name=f"Diagnosis {day}",
                    healthy=day != MAX_DIAGNOSES,
                    advice="Remove the yellow leaves. " * 20 if day == MAX_DIAGNOSES else None,
                    provider="gemini",
                    created_at=datetime(2026, 6, 1 + day, 10),
                )
            )
        session.add_all(
            [
                GardenTask(
                    field_id=1,
                    title="Weed the north zone",
                    source="user",
                    completed_at=datetime(2026, 6, 9, 18),
                ),
                GardenTask(
                    field_id=1,
                    title="Old task",
                    source="user",
                    completed_at=datetime(2026, 5, 1, 18),
                ),
                GardenTask(field_id=1, title="Tie the tomatoes", source="user", due_on=TODAY),
                GardenTask(field_id=1, title="Someday", source="user"),
                GardenTask(field_id=2, title="Other garden", source="user"),
            ]
        )
        session.add_all(
            [
                ConteMercat(
                    id=FERTILIZER_ID,
                    product="Adob orgànic per tomàquets",
                    description="Ric en potassi per a la floració.",
                    price=12.5,
                    left_units=4,
                    image_urls=["https://example.com/adob.png"],
                    created_at=datetime(2026, 6, 2),
                ),
                ConteMercat(
                    id=COMPOST_ID,
                    product="Saco de tierra",
                    description="Compost de jardín",
                    price=6,
                    left_units=10,
                    created_at=datetime(2026, 6, 1),
                ),
                ConteMercat(
                    id=HIDDEN_ID,
                    product="Adob retirat",
                    price=3,
                    left_units=5,
                    is_hidden=True,
                ),
                ConteMercat(id=EMPTY_ID, product="Adob esgotat", price=3, left_units=0),
                ConteMercat(
                    id=NEEM_ID,
                    product="Oli de neem",
                    description="Insecticida natural",
                    price=9,
                    left_units=2,
                ),
            ]
        )
        await session.commit()
    async with factory() as session:
        yield session
    await engine.dispose()


async def place_garden(db, field_id=1):
    await db.execute(update(Field).where(Field.id == field_id).values(lat=41.6, lon=0.62))
    await db.commit()


class FakeForecast:
    def __init__(self, rain_mm: list[float] | Exception):
        self.rain_mm = rain_mm
        self.calls: list[tuple] = []

    async def get_days(self, latitude, longitude, days):
        self.calls.append((latitude, longitude, days))
        if isinstance(self.rain_mm, Exception):
            raise self.rain_mm
        return [
            DayWeather(
                day=TODAY + timedelta(days=index),
                et0_mm=3,
                rain_mm=rain,
                rain_probability_percent=80 if rain else 5,
                temperature_max_c=18.44,
                temperature_min_c=7.0,
            )
            for index, rain in enumerate(self.rain_mm)
        ]


class Recorder:
    def __init__(self, answer: str | Exception):
        self.answer = answer
        self.prompts: list[str] = []

    async def __call__(self, prompt: str) -> str:
        self.prompts.append(prompt)
        if isinstance(self.answer, Exception):
            raise self.answer
        return self.answer


# Topic and parsing ---------------------------------------------------------------------


@pytest.mark.parametrize(
    "question, topic",
    [
        ("Che concime mi consigli per i pomodori?", "fertilizer"),
        ("¿Qué abono uso?", "fertilizer"),
        ("Quin adob faig servir?", "fertilizer"),
        ("Do I need compost or manure?", "fertilizer"),
        ("¿Qué hago con el estiércol?", "fertilizer"),
        ("Le foglie hanno dei parassiti", "pests"),
        ("Tengo una plaga de pulgones", "pests"),
        ("Is this a fungal disease?", "pests"),
        ("Come sta andando il mio orto?", "general"),
    ],
)
def test_topic_of_question(question, topic):
    assert topic_of(question) == topic


def test_parse_advice_reads_the_json_answer():
    raw = '```json\n{"answer": " Use it. ", "product_id": "abc"}\n```'
    assert parse_advice(raw) == ("Use it.", "abc")
    assert parse_advice('{"answer": "Ok", "product_id": 5}') == ("Ok", None)


@pytest.mark.parametrize(
    "raw",
    ['{"answer": ""}', '{"product_id": null}', "no json", json.dumps({"answer": "x" * 1300})],
)
def test_parse_advice_rejects_bad_answers(raw):
    with pytest.raises(ValueError):
        parse_advice(raw)


# Garden data -----------------------------------------------------------------------------


async def test_garden_summary_reads_the_garden_data(db):
    summary = await GardenAdviceService(db, Recorder("")).garden_summary(1, TODAY)

    assert summary["garden"] == "Hort Nord"
    assert summary["soil_type"] == "loam"
    assert summary["zones"] == [
        {
            "zone": "Nord",
            "crop": "Tomàquet",
            "days_since_planting": 55,
            "expected_harvest": "2026-07-10",
            "previous_crops": ["Ceba"],
        },
        {"zone": "Sud", "crop": "Maduixa"},
        {"zone": "Camí", "crop": None},
    ]
    assert summary["latest_sensor_reading"] == {
        "date": "2026-06-09",
        "soil_moisture_percent": 34.2,
        "air_temperature_c": 22.5,
        "air_humidity_percent": 61.0,
        "light_lux": 12000.0,
        "simulated": False,
    }
    # Newest first, only the last ones, long advice cut.
    diagnoses = summary["photo_diagnoses"]
    assert [item["plant_or_problem"] for item in diagnoses] == [
        "Diagnosis 3",
        "Diagnosis 2",
        "Diagnosis 1",
    ]
    assert diagnoses[0]["healthy"] is False
    assert len(diagnoses[0]["saved_advice"]) == 240
    assert diagnoses[0]["saved_advice"].endswith("…")
    assert summary["work_done"][0] == {"date": "2026-06-09", "task": "Weed the north zone"}
    assert summary["open_tasks"] == [
        {"due": "2026-06-10", "task": "Tie the tomatoes"},
        {"due": None, "task": "Someday"},
    ]


async def test_garden_summary_prefers_the_real_sensor_over_a_newer_simulated_one(db):
    # The simulated device made before the board was connected keeps writing
    # readings: they must not hide the real, dry soil.
    db.add(Device(id="sim-old", field_id=1, battery_status=True, is_simulated=True))
    await db.flush()
    db.add(
        Telemetry(
            device_id="sim-old",
            timestamp=datetime(2026, 6, 10, 9),
            soil_moisture_percent=55,
            air_temperature_c=19,
        )
    )
    await db.commit()

    summary = await GardenAdviceService(db, Recorder("")).garden_summary(1, TODAY)

    assert summary["latest_sensor_reading"]["soil_moisture_percent"] == 34.2
    assert summary["latest_sensor_reading"]["simulated"] is False


async def test_garden_summary_of_a_whole_field_garden_with_simulated_sensor(db):
    summary = await GardenAdviceService(db, Recorder("")).garden_summary(3, TODAY)

    assert summary["zones"] == [{"zone": "Whole", "crop": "Maduixa"}]
    assert summary["latest_sensor_reading"]["simulated"] is True


async def test_garden_summary_of_an_empty_garden(db):
    summary = await GardenAdviceService(db, Recorder("")).garden_summary(2, TODAY)

    assert summary["zones"] == []
    assert summary["latest_sensor_reading"] is None
    assert summary["photo_diagnoses"] == []
    assert summary["work_done"] == []
    assert summary["open_tasks"] == [{"due": None, "task": "Other garden"}]


# Market products -------------------------------------------------------------------------


async def test_market_products_on_sale_that_match_the_topic(db):
    service = GardenAdviceService(db, Recorder(""))

    fertilizers = await service.market_products("fertilizer")
    assert [item.id for item in fertilizers] == [FERTILIZER_ID, COMPOST_ID]
    assert [item.id for item in await service.market_products("pests")] == [NEEM_ID]
    assert await service.market_products("general") == []


async def test_market_products_are_limited(db):
    for index in range(MAX_PRODUCTS + 2):
        db.add(ConteMercat(product=f"Fertilizer {index}", price=1, left_units=1))
    await db.commit()

    products = await GardenAdviceService(db, Recorder("")).market_products("fertilizer")
    assert len(products) == MAX_PRODUCTS


# Answer ----------------------------------------------------------------------------------


async def test_gemini_answers_from_the_data_and_picks_one_product(db):
    ask = Recorder(
        json.dumps(
            {
                "answer": "Your tomatoes in Nord are flowering: use a potassium fertilizer.",
                "product_id": str(FERTILIZER_ID),
            }
        )
    )

    result = await GardenAdviceService(db, ask).answer("Che concime uso?", "it", 1)

    assert result.source == "gemini"
    assert result.explanation.startswith("Your tomatoes")
    assert result.advice.topic == "fertilizer"
    assert result.advice.suggested_product_id == FERTILIZER_ID
    assert [item.id for item in result.advice.products] == [FERTILIZER_ID]
    assert result.advice.products[0].image_url == "https://example.com/adob.png"
    assert result.advice.products[0].price == 12.5
    # One call, with the garden data and only the matching products.
    assert len(ask.prompts) == 1
    prompt = ask.prompts[0]
    assert "Italian" in prompt
    assert "Tomàquet" in prompt and "Diagnosis 3" in prompt
    assert "Adob orgànic" in prompt and "Saco de tierra" in prompt
    assert "Oli de neem" not in prompt and "Adob retirat" not in prompt


async def test_a_product_that_was_not_given_is_never_suggested(db):
    ask = Recorder(json.dumps({"answer": "Buy this.", "product_id": str(HIDDEN_ID)}))

    result = await GardenAdviceService(db, ask).answer("Les fulles tenen pugó?", "ca", 1)

    assert result.source == "gemini"
    assert HIDDEN_ID not in [item.id for item in result.advice.products]
    assert result.advice.suggested_product_id != HIDDEN_ID


async def test_a_fertilizer_question_always_gets_a_market_product(db):
    # Gemini picked no product, or one that was not given: the best match is used.
    for product_id in (None, str(HIDDEN_ID)):
        ask = Recorder(json.dumps({"answer": "Use some fertilizer.", "product_id": product_id}))

        result = await GardenAdviceService(db, ask).answer("Quin adob?", "ca", 1)

        assert result.advice.topic == "fertilizer"
        assert len(result.advice.products) == 1
        assert result.advice.suggested_product_id == result.advice.products[0].id
        assert result.advice.suggested_product_id != HIDDEN_ID


@pytest.mark.parametrize(
    "question",
    [
        "Cosa posso usare per far crescere meglio le piante?",
        "¿Qué uso para que crezcan mis tomates?",
        "What helps my plants grow?",
    ],
)
def test_helping_the_plants_grow_is_a_fertilizer_question(question):
    assert topic_of(question) == "fertilizer"


async def test_only_the_part_beyond_water_is_answered(db):
    await place_garden(db)
    ask = Recorder(RuntimeError("down"))

    result = await GardenAdviceService(
        db, ask, today=lambda: TODAY, forecast=FakeForecast([0, 0, 0])
    ).answer("Devo annaffiare e che concime uso?", "it", 1, watering_answered=True)

    # The simulation already answered the watering: the template does not repeat it.
    assert "annaffia" not in result.explanation
    assert "Nel nostro market" in result.explanation


def test_advice_prompt_for_the_part_beyond_water():
    prompt = build_advice_prompt("q", {}, [], "it", watering_answered=True)
    assert "answer only the other part" in prompt
    assert "answer only the other part" not in build_advice_prompt("q", {}, [], "it")
    assert "always suggest the one that fits best" in prompt


async def test_the_topic_read_by_gemini_wins(db):
    ask = Recorder(json.dumps({"answer": "Neem.", "product_id": None}))

    result = await GardenAdviceService(db, ask).answer("Le foglie sono strane", "it", 1, "pests")

    assert result.advice.topic == "pests"
    assert "Oli de neem" in ask.prompts[0]


async def test_template_answer_when_gemini_fails(db):
    result = await GardenAdviceService(
        db, Recorder(RuntimeError("down")), today=lambda: TODAY
    ).answer("Che concime uso?", "it", 1)

    assert result.source == "template"
    assert result.explanation.startswith("Il tuo orto Hort Nord: Nord: Tomàquet (55 giorni")
    assert "umidità del suolo 34.2%" in result.explanation
    assert "Ultima diagnosi da foto (2026-06-04): Diagnosis 3, da curare." in result.explanation
    assert "Nel nostro market: Adob orgànic per tomàquets, Saco de tierra." in result.explanation
    assert result.explanation.endswith("riprova tra qualche minuto.")
    # Without Gemini every product found is shown.
    assert [item.id for item in result.advice.products] == [FERTILIZER_ID, COMPOST_ID]
    assert result.advice.suggested_product_id is None


async def test_template_answer_when_gemini_writes_no_json(db):
    result = await GardenAdviceService(db, Recorder("Sure!")).answer("How is it going?", "en", 2)

    assert result.source == "template"
    assert result.explanation.startswith("Your garden Buit: no zones with crops yet.")
    assert result.advice.products == []


@pytest.mark.parametrize("language", ["ca", "es", "en", "it", "fr"])
def test_template_advice_in_every_language(language):
    summary = {
        "garden": "Hort",
        "zones": [{"zone": "A", "crop": None}],
        "latest_sensor_reading": {
            "date": "2026-06-09",
            "soil_moisture_percent": None,
            "air_temperature_c": 20.0,
            "simulated": True,
        },
        "photo_diagnoses": [
            {
                "date": "2026-06-08",
                "plant_or_problem": "Oidi",
                "healthy": None,
                "saved_advice": None,
            }
        ],
    }

    text = template_advice(summary, [], language)

    assert "A: " in text and "2026-06-09" in text and "Oidi" in text
    assert "?%" in text and "20 °C" in text


def test_advice_prompt_keeps_the_rules():
    prompt = build_advice_prompt("Che concime?", {"garden": "Hort"}, [], "it")

    assert "Italian" in prompt
    assert "Never suggest a product that is not in the list" in prompt
    assert "follow the dose on the" in prompt
    assert '"product_id":null' in prompt


# Soil assessment: decided by the backend, explained by the model --------------------


@pytest.mark.parametrize(
    "moisture, state",
    [
        (None, None),
        (3, "very_dry"),
        (19.9, "very_dry"),
        (20, "dry"),
        (34.9, "dry"),
        (35, "ok"),
        (70, "ok"),
        (70.1, "wet"),
    ],
)
def test_soil_state_uses_the_app_thresholds(moisture, state):
    assert soil_state(moisture) == state


@pytest.mark.parametrize(
    "state, rain, advice",
    [
        (None, 10, "unknown"),
        ("very_dry", None, "water_now"),
        ("dry", 4.9, "water_now"),
        ("dry", 5, "rain_expected"),
        ("ok", 0, "no_water_needed"),
        ("wet", 0, "do_not_water"),
    ],
)
def test_watering_advice(state, rain, advice):
    assert watering_advice(state, rain) == advice


def test_assess_adds_the_rain_of_the_next_two_days():
    summary = {
        "latest_sensor_reading": {"soil_moisture_percent": 3.0},
        "weather_next_days": [{"rain_mm": 2.5}, {"rain_mm": 3.0}, {"rain_mm": 40.0}],
    }

    assert assess(summary) == {
        "soil_moisture_percent": 3.0,
        "soil_state": "very_dry",
        "rain_next_2_days_mm": 5.5,
        "watering": "rain_expected",
    }
    assert assess({"latest_sensor_reading": None})["watering"] == "unknown"


async def test_dry_soil_without_rain_must_be_watered(db):
    await place_garden(db)
    forecast = FakeForecast([0, 0.4, 0])

    summary = await GardenAdviceService(db, Recorder(""), forecast=forecast).garden_summary(
        1, TODAY
    )

    assert forecast.calls == [(41.6, 0.62, 3)]
    assert summary["weather_next_days"][0] == {
        "date": "2026-06-10",
        "rain_mm": 0.0,
        "rain_probability_percent": 5,
        "temp_max_c": 18.4,
        "temp_min_c": 7.0,
    }
    assert summary["assessment"] == {
        "soil_moisture_percent": 34.2,
        "soil_state": "dry",
        "rain_next_2_days_mm": 0.4,
        "watering": "water_now",
    }


async def test_rain_coming_means_waiting(db):
    await place_garden(db)

    summary = await GardenAdviceService(
        db, Recorder(""), forecast=FakeForecast([8.3, 0, 0])
    ).garden_summary(1, TODAY)

    assert summary["assessment"]["watering"] == "rain_expected"


async def test_the_advice_works_without_the_forecast(db):
    await place_garden(db)

    summary = await GardenAdviceService(
        db, Recorder(""), forecast=FakeForecast(RuntimeError("down"))
    ).garden_summary(1, TODAY)

    assert summary["weather_next_days"] is None
    assert summary["assessment"]["watering"] == "water_now"
    # A garden without a location gets no forecast call at all.
    no_location = FakeForecast([0, 0, 0])
    await GardenAdviceService(db, Recorder(""), forecast=no_location).garden_summary(2, TODAY)
    assert no_location.calls == []


async def test_the_assessment_is_sent_to_gemini(db):
    ask = Recorder(json.dumps({"answer": "Water today.", "product_id": None}))

    await GardenAdviceService(db, ask, today=lambda: TODAY).answer("Devo annaffiare?", "it", 1)

    prompt = ask.prompts[0]
    assert '"watering": "water_now"' in prompt
    assert '"soil_state": "dry"' in prompt


def test_advice_prompt_says_how_to_use_the_assessment():
    prompt = build_advice_prompt("Devo annaffiare?", {"garden": "Hort"}, [], "it")

    assert "Never contradict it" in prompt
    assert "'water_now'" in prompt
    assert "Write numbers with digits" in prompt
    assert "Only when the sensor reading has simulated: true" in prompt


@pytest.mark.parametrize(
    "language, sentence",
    [
        ("it", "Il suolo è secco (3%): annaffia oggi"),
        ("es", "El suelo está seco (3%): riega hoy"),
        ("ca", "El sòl és sec (3%): rega avui"),
        ("en", "The soil is dry (3%): water today"),
    ],
)
def test_template_starts_from_the_watering_advice(language, sentence):
    summary = {
        "garden": "Hort",
        "zones": [],
        "latest_sensor_reading": None,
        "photo_diagnoses": [],
        "assessment": {
            "soil_moisture_percent": 3.0,
            "rain_next_2_days_mm": 0.0,
            "watering": "water_now",
        },
    }

    assert sentence in template_advice(summary, [], language)


def test_template_says_to_wait_for_the_rain():
    summary = {
        "garden": "Hort",
        "zones": [],
        "assessment": {
            "soil_moisture_percent": 12.0,
            "rain_next_2_days_mm": 8.3,
            "watering": "rain_expected",
        },
    }

    text = template_advice(summary, [], "it")

    assert "sono previsti 8.3 mm di pioggia" in text
