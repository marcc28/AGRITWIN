import json
from datetime import date, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import services.water_question_service as wq
from models.water_question import GardenAdvice, WaterQuestionRequest
from models.water_simulation import (
    SoilReadingSummary,
    WaterSimulationRequest,
    WaterSimulationResponse,
)
from prompts.water_question_prompt import build_explain_prompt
from services.garden_advice_service import AdviceResult
from services.water_balance import DayWeather
from services.water_question_service import (
    TEXTS,
    Interpretation,
    WaterQuestionService,
    allowed_numbers,
    ask_gemini,
    build_facts,
    guess_interpretation,
    parse_interpretation,
    rain_comparison,
    scenario_for,
    soil_now,
    template_explanation,
    uses_only_known_numbers,
)
from services.water_simulation_service import PlantedZone, simulate_planted_zone

USER_ID = "user"
SQUARE = [
    {"lat": 41.6176, "lon": 0.6200},
    {"lat": 41.6176, "lon": 0.6202},
    {"lat": 41.6177, "lon": 0.6202},
    {"lat": 41.6177, "lon": 0.6200},
]
FIELD = SimpleNamespace(soil_type="loam", boundary=SQUARE, excluded_zones=None)
ZONE = PlantedZone(2, "Bancal 1", False, SQUARE, 20, "Tomate", None, [], None)


def forecast(days, rain_on=()):
    return [
        DayWeather(
            day=date(2026, 6, 1) + timedelta(days=i),
            et0_mm=5.0,
            rain_mm=30.0 if i in rain_on else 0.0,
        )
        for i in range(days)
    ]


def simulation(request: WaterSimulationRequest, status="ok", simulated=False, rain_on=(2, 5)):
    zones = []
    if status == "ok":
        zones = [
            simulate_planted_zone(
                ZONE,
                field=FIELD,
                starting_moisture=45.0,
                weather=forecast(request.days, rain_on),
                request=request,
            )
        ]
    return WaterSimulationResponse(
        field_id=3,
        field_name="Hort",
        status=status,
        simulated_data=simulated,
        soil_type="loam",
        scenario=request,
        generated_at=datetime(2026, 6, 1, 9),
        zones=zones,
    )


def make_simulation_service(status="ok", simulated=False, rain_on=(2, 5)):
    return SimpleNamespace(
        simulate=AsyncMock(
            side_effect=lambda _user, _field, request: simulation(
                request, status, simulated, rain_on
            )
        ),
        ensure_field_of_user=AsyncMock(return_value=None),
    )


def make_ask(interpretation: dict | Exception, explanation: str | Exception | None = None):
    prompts = []

    async def ask(prompt: str) -> str:
        prompts.append(prompt)
        reply = interpretation if "choose how to call" in prompt else explanation
        if isinstance(reply, Exception):
            raise reply
        if isinstance(reply, dict):
            return f"```json\n{json.dumps(reply)}\n```"
        return reply or ""

    ask.prompts = prompts
    return ask


def question(text="Què passa si no rego durant 10 dies?", lang="ca"):
    return WaterQuestionRequest(question=text, lang=lang)


# Reading the question ---------------------------------------------------------------


def test_parse_interpretation_reads_the_json_call():
    raw = 'Sure: {"intent":"fixed_irrigation","days":7,"amount_mm":12.5,"every_days":3}'
    assert parse_interpretation(raw) == Interpretation("fixed_irrigation", 7, 12.5, 3)


def test_parse_interpretation_ignores_invalid_arguments():
    raw = '{"intent":"no_irrigation","days":-4,"amount_mm":true,"every_days":"two"}'
    assert parse_interpretation(raw) == Interpretation("no_irrigation")


def test_parse_interpretation_reads_a_part_beyond_water():
    raw = '{"intent":"no_irrigation","days":null,"beyond_water":true}'
    assert parse_interpretation(raw) == Interpretation("no_irrigation", beyond_water=True)
    # Only a real true counts.
    raw = '{"intent":"no_irrigation","beyond_water":"yes"}'
    assert parse_interpretation(raw).beyond_water is False


@pytest.mark.parametrize(
    ("text", "beyond"),
    [
        ("Cosa succede alle mie piante se non le innaffio, e se pianto altro dopo?", True),
        ("Cosa succede alle mie piante se non le innaffio?", False),
        ("¿Qué pasa si no riego y luego siembro lechugas?", True),
        ("¿Qué pasa con mis plantas si no riego?", False),
        ("Què passa si no rego i després planto tomàquets?", True),
        ("What if I don't water and plant beans next week?", True),
        ("What happens to my plants if I don't water?", False),
        # "Plantes" is the Catalan for plants, "sembro" the Italian for "I seem".
        ("Què passa amb les plantes si no rego?", False),
        ("Sembro distratto: quanta acqua serve questa settimana?", False),
        ("Quanta acqua serve e quanto sarà il raccolto?", True),
        ("La pioggia basta o devo concimare?", True),
    ],
)
def test_keyword_reading_finds_a_part_beyond_water(text, beyond):
    assert guess_interpretation(text).beyond_water is beyond


def test_parse_interpretation_reads_the_advice_topic():
    raw = '{"intent":"garden_advice","topic":"fertilizer","days":null}'
    assert parse_interpretation(raw) == Interpretation("garden_advice", topic="fertilizer")
    unknown = parse_interpretation('{"intent":"garden_advice","topic":"weather"}')
    assert unknown.topic is None


@pytest.mark.parametrize("raw", ['{"intent":"delete_garden"}', "no json here", "[1, 2]"])
def test_parse_interpretation_rejects_bad_answers(raw):
    with pytest.raises(ValueError):
        parse_interpretation(raw)


@pytest.mark.parametrize(
    ("text", "intent", "days"),
    [
        ("Què passa si no rego durant 10 dies?", "no_irrigation", 10),
        ("¿Qué pasa si no riego en 12 días?", "no_irrigation", 12),
        ("Cosa succede senza irrigare per 20 giorni?", "no_irrigation", 16),
        ("Cosa succede senza irrigare tra 2 settimane?", "no_irrigation", 14),
        ("¿Y si no riego dos semanas?", "no_irrigation", 14),
        ("What if I don't water next week?", "no_irrigation", 7),
        ("Quindici giorni senza annaffiare", "no_irrigation", 14),
        ("Quanta acqua serve in 3 settimane?", "water_need", 16),
        ("Necessito aigua per a una setmana?", "water_need", 7),
        ("E la prossima settimana piove?", "rain_vs_irrigation", 7),
        ("Quanta acqua serve per 0 giorni?", "water_need", None),
        ("Quanta acqua serve fino al 12?", "water_need", 12),
        ("What if I don't water for 5 days?", "no_irrigation", 5),
        ("¿La lluvia de la semana que viene sustituye el riego?", "rain_vs_irrigation", 7),
        ("Quanta acqua serve nei prossimi 7 giorni?", "water_need", 7),
        ("Who won the match yesterday?", "unsupported", None),
        # Not a water simulation, but about the garden: answered from its data.
        ("Che concime mi consigli per i pomodori?", "garden_advice", None),
        ("¿Cómo va mi huerto?", "garden_advice", None),
        ("Com va l'hort aquesta setmana?", "garden_advice", None),
        ("What about the photo I sent yesterday?", "garden_advice", None),
        ("Ho visto dei parassiti sulle fragole", "garden_advice", None),
        ("Què em recomanes comprar al mercat?", "garden_advice", None),
        # "È stato" is not a question about the garden state.
        ("Chi ha vinto ieri? È stato il Barça?", "unsupported", None),
    ],
)
def test_keyword_reading_when_gemini_is_down(text, intent, days):
    result = guess_interpretation(text)
    assert result.intent == intent
    assert result.days == days


def test_scenario_defaults_and_limits():
    assert scenario_for(Interpretation("no_irrigation")).model_dump() == {
        "days": 10,
        "irrigation": "none",
        "amount_mm": 0.0,
        "every_days": 1,
        "ignore_rain": False,
    }
    assert scenario_for(Interpretation("water_need", days=40)).days == 16
    assert scenario_for(Interpretation("rain_vs_irrigation")).irrigation == "auto"
    fixed = scenario_for(Interpretation("fixed_irrigation", amount_mm=500, every_days=30))
    assert (fixed.irrigation, fixed.amount_mm, fixed.every_days) == ("fixed", 100.0, 16)
    default_fixed = scenario_for(Interpretation("fixed_irrigation"))
    assert (default_fixed.amount_mm, default_fixed.every_days) == (10.0, 2)


# Number check -----------------------------------------------------------------------


def test_numbers_of_the_facts_are_allowed_with_rounding_and_dates():
    facts = {"moisture": 34.87, "liters": 1234.5, "first": date(2026, 6, 4), "name": "Bancal 1"}
    allowed = allowed_numbers(facts)
    assert {34.87, 35.0, 34.9, 1234.5, 2026.0, 6.0, 4.0, 1.0} <= allowed

    assert uses_only_known_numbers("Baixa al 34,9% i calen 1.234,5 litres.", facts)
    assert uses_only_known_numbers("It drops to 35% and needs 1,234.5 litres.", facts)
    assert uses_only_known_numbers("Water stress from 2026-06-04 in Bancal 1.", facts)
    assert not uses_only_known_numbers("It drops to 28% by Friday.", facts)
    assert not uses_only_known_numbers("It needs 1.300 litres.", facts)


# Explanation ------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_no_irrigation_question_runs_the_simulation_and_uses_geminis_checked_text():
    service_sim = make_simulation_service()
    request = WaterSimulationRequest(days=10, irrigation="none")
    result_sim = simulation(request)
    zone = result_sim.zones[0]
    text = (
        f"Sense regar, la humitat baixa del {zone.initial_soil_moisture_percent}% al "
        f"{zone.final_soil_moisture_percent}% en 10 dies."
    )
    ask = make_ask({"intent": "no_irrigation", "days": 10}, text)

    result = await WaterQuestionService(service_sim, ask).answer(USER_ID, 3, question())

    assert result.intent == "no_irrigation"
    assert result.explanation_source == "gemini"
    assert result.explanation == text
    assert result.scenario.irrigation == "none"
    assert result.simulation.zones[0].days
    assert service_sim.simulate.await_args_list[0].args[2] == request
    # The question is only data inside the prompt, and the facts carry the numbers.
    assert json.dumps("Què passa si no rego durant 10 dies?", ensure_ascii=False) in ask.prompts[0]
    assert str(zone.final_soil_moisture_percent) in ask.prompts[1]


@pytest.mark.asyncio
async def test_invented_number_falls_back_to_the_template():
    ask = make_ask({"intent": "no_irrigation", "days": 10}, "La humitat baixarà al 77%.")
    result = await WaterQuestionService(make_simulation_service(), ask).answer(
        USER_ID, 3, question()
    )
    zone = result.simulation.zones[0]
    assert result.explanation_source == "template"
    assert "Bancal 1 (Tomate)" in result.explanation
    assert f"{zone.final_soil_moisture_percent}%" in result.explanation
    assert "77%" not in result.explanation


@pytest.mark.asyncio
@pytest.mark.parametrize("explanation", [RuntimeError("quota"), "", "x" * 2000])
async def test_gemini_failure_or_bad_text_uses_the_template(explanation):
    ask = make_ask({"intent": "water_need", "days": 7}, explanation)
    result = await WaterQuestionService(make_simulation_service(), ask).answer(
        USER_ID, 3, question("Quanta aigua cal?")
    )
    assert result.explanation_source == "template"
    assert result.explanation


@pytest.mark.asyncio
async def test_part_beyond_water_goes_to_gemini_as_a_fact():
    ask = make_ask({"intent": "no_irrigation", "beyond_water": True}, "Senza acqua soffre.")
    result = await WaterQuestionService(make_simulation_service(), ask).answer(
        USER_ID, 3, question("E se non annaffio e poi pianto altro?", "it")
    )
    assert result.intent == "no_irrigation"
    assert '"beyond_water": true' in ask.prompts[1]
    assert "cannot be answered here yet" in ask.prompts[1]


@pytest.mark.asyncio
async def test_template_says_what_it_cannot_simulate():
    ask = make_ask(RuntimeError("down"), RuntimeError("down"))
    result = await WaterQuestionService(make_simulation_service(), ask).answer(
        USER_ID, 3, question("Cosa succede se non annaffio e poi pianto altro?", "it")
    )
    assert result.explanation_source == "template"
    assert TEXTS["it"]["beyond_water"] in result.explanation
    # The answer about the water comes first.
    assert result.explanation.index("Bancal 1") < result.explanation.index(
        TEXTS["it"]["beyond_water"]
    )


@pytest.mark.parametrize("lang", ["ca", "es", "en", "it"])
def test_beyond_water_template_has_no_number(lang):
    sim = simulation(WaterSimulationRequest(days=5, irrigation="none"))
    text = template_explanation("no_irrigation", lang, sim, None, beyond_water=True)
    assert TEXTS[lang]["beyond_water"] in text
    assert uses_only_known_numbers(text, build_facts("q", "no_irrigation", sim, None, True))
    assert TEXTS[lang]["beyond_water"] not in template_explanation("no_irrigation", lang, sim)


@pytest.mark.asyncio
async def test_gemini_down_for_the_question_uses_keywords():
    service_sim = make_simulation_service()
    ask = make_ask(RuntimeError("down"), RuntimeError("down"))
    result = await WaterQuestionService(service_sim, ask).answer(
        USER_ID, 3, question("¿Qué pasa si no riego en 12 días?", "es")
    )
    assert result.intent == "no_irrigation"
    assert result.scenario.days == 12
    assert "sin regar" in result.explanation


@pytest.mark.asyncio
async def test_rain_question_compares_with_and_without_rain():
    service_sim = make_simulation_service(rain_on=(1, 3, 5))
    ask = make_ask({"intent": "rain_vs_irrigation", "days": 7}, RuntimeError("down"))
    result = await WaterQuestionService(service_sim, ask).answer(
        USER_ID, 3, question("La pioggia sostituisce l'irrigazione?", "it")
    )

    first, second, today = service_sim.simulate.await_args_list
    assert first.args[2].ignore_rain is False
    assert second.args[2].ignore_rain is True
    # Today's decision is taken on the garden without irrigation.
    assert today.args[2].irrigation == "none"
    comparison = result.rain_comparison
    assert comparison.irrigation_with_rain_mm < comparison.irrigation_without_rain_mm
    assert comparison.saved_liters == pytest.approx(
        comparison.irrigation_without_rain_liters - comparison.irrigation_with_rain_liters
    )
    assert "Con la pioggia prevista" in result.explanation


@pytest.mark.asyncio
async def test_unsupported_question_checks_the_garden_and_does_not_simulate():
    service_sim = make_simulation_service()
    ask = make_ask({"intent": "unsupported"})
    result = await WaterQuestionService(service_sim, ask).answer(
        USER_ID, 3, question("Who won the match?", "en")
    )
    assert result.intent == "unsupported"
    assert result.simulation is None
    assert result.explanation == TEXTS["en"]["unsupported"]
    service_sim.ensure_field_of_user.assert_awaited_once_with(USER_ID, 3)
    service_sim.simulate.assert_not_called()


@pytest.mark.asyncio
async def test_advice_question_is_answered_from_the_garden_data():
    service_sim = make_simulation_service()
    advice = SimpleNamespace(
        answer=AsyncMock(
            return_value=AdviceResult(
                explanation="Use a potassium fertilizer.",
                source="gemini",
                advice=GardenAdvice(topic="fertilizer"),
            )
        )
    )
    ask = make_ask({"intent": "garden_advice", "topic": "fertilizer"})

    result = await WaterQuestionService(service_sim, ask, advice).answer(
        USER_ID, 3, question("Che concime uso?", "it")
    )

    assert result.intent == "garden_advice"
    assert result.explanation == "Use a potassium fertilizer."
    assert result.explanation_source == "gemini"
    assert result.advice.topic == "fertilizer"
    assert result.simulation is None
    # The garden is checked before its data is read, and nothing is simulated.
    service_sim.ensure_field_of_user.assert_awaited_once_with(USER_ID, 3)
    advice.answer.assert_awaited_once_with("Che concime uso?", "it", 3, "fertilizer")
    service_sim.simulate.assert_not_called()


@pytest.mark.asyncio
async def test_advice_question_without_the_advice_service_says_what_it_can_do():
    ask = make_ask({"intent": "garden_advice", "topic": "general"})

    result = await WaterQuestionService(make_simulation_service(), ask).answer(
        USER_ID, 3, question("How is my garden going?", "en")
    )

    assert result.intent == "garden_advice"
    assert result.explanation == TEXTS["en"]["unsupported"]
    assert result.advice is None


@pytest.mark.asyncio
async def test_garden_that_cannot_be_simulated_says_so_without_asking_gemini():
    ask = make_ask({"intent": "water_need"}, "should not be used")
    result = await WaterQuestionService(
        make_simulation_service(status="no_soil_reading"), ask
    ).answer(USER_ID, 3, question("How much water?", "en"))
    assert result.explanation == TEXTS["en"]["no_soil_reading"]
    assert result.simulation.zones == []
    assert len(ask.prompts) == 1  # only the question was read


# Templates --------------------------------------------------------------------------


@pytest.mark.parametrize("lang", ["ca", "es", "en", "it"])
@pytest.mark.parametrize(
    "request_",
    [
        WaterSimulationRequest(days=10, irrigation="none"),
        WaterSimulationRequest(days=3, irrigation="none"),
        WaterSimulationRequest(days=7, irrigation="auto"),
        WaterSimulationRequest(days=2, irrigation="auto"),
        WaterSimulationRequest(days=7, irrigation="fixed", amount_mm=40, every_days=1),
        WaterSimulationRequest(days=7, irrigation="fixed", amount_mm=2, every_days=3),
    ],
)
def test_templates_use_the_calculated_numbers(lang, request_):
    intent = {"none": "no_irrigation", "auto": "water_need", "fixed": "fixed_irrigation"}[
        request_.irrigation
    ]
    sim = simulation(request_, simulated=True, rain_on=())
    text = template_explanation(intent, lang, sim)
    facts = build_facts("q", intent, sim, None)
    assert "Bancal 1" in text
    assert uses_only_known_numbers(text, facts)
    assert TEXTS[lang]["simulated"] in text
    assert (TEXTS[lang]["horizon"] in text) is (request_.days > 7)


@pytest.mark.parametrize("lang", ["ca", "es", "en", "it"])
def test_rain_templates(lang):
    request_ = WaterSimulationRequest(days=7, irrigation="auto")
    replaced = rain_comparison(
        simulation(request_, rain_on=range(7)),
        simulation(request_.model_copy(update={"ignore_rain": True}), rain_on=()),
    )
    assert replaced.rain_replaces_irrigation
    text = template_explanation("rain_vs_irrigation", lang, simulation(request_), replaced)
    assert TEXTS[lang]["rain_replaces"].strip() in text

    no_area = replaced.model_copy(
        update={
            "rain_replaces_irrigation": False,
            "irrigation_with_rain_liters": None,
            "saved_liters": None,
        }
    )
    text = template_explanation("rain_vs_irrigation", lang, simulation(request_), no_area)
    assert " mm" in text


@pytest.mark.parametrize("status", ["no_location", "no_crop_zone", "no_soil_reading"])
def test_status_templates(status):
    sim = simulation(WaterSimulationRequest(), status=status)
    assert template_explanation("water_need", "it", sim) == TEXTS["it"][status]


def test_unknown_language_falls_back_to_english():
    assert template_explanation("unsupported", "fr", None) == TEXTS["en"]["unsupported"]


def test_rain_comparison_without_zone_area_has_no_litres():
    request_ = WaterSimulationRequest(days=7, irrigation="auto")
    sim = simulation(request_, rain_on=())
    zone = sim.zones[0].model_copy(update={"total_irrigation_liters": None})
    sim = sim.model_copy(update={"zones": [zone]})
    comparison = rain_comparison(sim, sim)
    assert comparison.irrigation_with_rain_liters is None
    assert comparison.saved_liters is None
    assert comparison.rain_replaces_irrigation is False


@pytest.mark.parametrize("lang", ["ca", "es", "en", "it"])
def test_no_irrigation_needed_when_it_rains_every_day(lang):
    sim = simulation(WaterSimulationRequest(days=5, irrigation="auto"), rain_on=range(5))
    assert sim.zones[0].total_irrigation_mm == 0
    text = template_explanation("water_need", lang, sim)
    assert text.startswith(TEXTS[lang]["need_none"].format(zone="Bancal 1", crop="Tomate", days=5))


def test_zone_without_area_speaks_in_mm():
    request_ = WaterSimulationRequest(days=7, irrigation="auto")
    sim = simulation(request_, rain_on=())
    zone = sim.zones[0].model_copy(update={"total_irrigation_liters": None})
    sim = sim.model_copy(update={"zones": [zone]})
    assert "litres" not in template_explanation("water_need", "en", sim)


# Gemini client ----------------------------------------------------------------------


@pytest.mark.asyncio
async def test_ask_gemini_uses_the_configured_model(monkeypatch):
    calls = {}

    class FakeInteractions:
        async def create(self, **kwargs):
            calls.update(kwargs)
            return SimpleNamespace(output_text="hello")

    class FakeClient:
        def __init__(self, api_key):
            calls["api_key"] = api_key
            self.aio = SimpleNamespace(interactions=FakeInteractions())

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("MODEL_USE_IN_RECOMENDATION", "gemini-model")
    monkeypatch.setattr(wq.genai, "Client", FakeClient)

    assert await ask_gemini("prompt") == "hello"
    assert calls["model"] == "gemini-model"
    assert calls["api_key"] == "key"
    assert calls["input"] == "prompt"


@pytest.mark.asyncio
async def test_ask_gemini_errors(monkeypatch):
    class EmptyClient:
        def __init__(self, api_key):
            create = AsyncMock(return_value=SimpleNamespace(output_text=""))
            self.aio = SimpleNamespace(interactions=SimpleNamespace(create=create))

    monkeypatch.setattr(wq.genai, "Client", EmptyClient)
    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("MODEL_USE_IN_RECOMENDATION", "model")
    with pytest.raises(RuntimeError):
        await ask_gemini("prompt")

    monkeypatch.setenv("GEMINI_API_KEY", "")
    with pytest.raises(RuntimeError):
        await ask_gemini("prompt")


# Today's real situation -------------------------------------------------------------


def garden_today(moisture: float, rain_on=(), days=7) -> WaterSimulationResponse:
    """The garden simulated without irrigation, from a sensor reading of today."""
    request = WaterSimulationRequest(days=days, irrigation="none")
    return WaterSimulationResponse(
        field_id=3,
        field_name="Hort",
        status="ok",
        simulated_data=False,
        soil_type="loam",
        scenario=request,
        generated_at=datetime(2026, 6, 1, 9),
        soil_reading=SoilReadingSummary(
            soil_moisture_percent=moisture,
            measured_at=datetime(2026, 6, 1, 8),
            device_count=1,
        ),
        zones=[
            simulate_planted_zone(
                ZONE,
                field=FIELD,
                starting_moisture=moisture,
                weather=forecast(days, rain_on),
                request=request,
            )
        ],
    )


def watered_today(moisture: float, rain_on=(), days=7) -> WaterSimulationResponse:
    """The same garden watered each time the plants get thirsty."""
    garden = garden_today(moisture, rain_on, days)
    request = WaterSimulationRequest(days=days, irrigation="auto")
    zone = simulate_planted_zone(
        ZONE,
        field=FIELD,
        starting_moisture=moisture,
        weather=forecast(days, rain_on),
        request=request,
    )
    return garden.model_copy(update={"scenario": request, "zones": [zone]})


def test_a_dry_soil_without_rain_is_watered_today():
    now = soil_now(garden_today(40), watered_today(40))
    assert now.watering == "water_now"
    assert now.measured_soil_moisture_percent == 40
    assert now.rain_next_2_days_mm == 0
    assert [day.rain_mm for day in now.rain_next_days] == [0, 0, 0]
    [zone] = now.zones
    assert (zone.zone, zone.crop, zone.thirsty_today) == ("Bancal 1", "Tomate", True)
    # Today's water brings the soil back, in mm and in whole liters for the zone.
    watered = watered_today(40).zones[0]
    assert zone.water_today_mm == round(watered.days[0].irrigation_mm, 1)
    assert zone.water_today_liters == round(watered.days[0].irrigation_mm * watered.area_m2)
    assert now.water_today_total_liters == zone.water_today_liters


def test_no_water_amount_without_the_watered_garden():
    now = soil_now(garden_today(40))
    assert now.watering == "water_now"
    assert now.zones[0].water_today_mm is None
    assert now.water_today_total_liters is None


def test_a_dry_soil_can_wait_for_enough_rain():
    now = soil_now(garden_today(40, rain_on=(1,)), watered_today(40, rain_on=(1,)))
    assert now.watering == "rain_expected"
    assert now.rain_next_2_days_mm == 30
    assert [day.rain_mm for day in now.rain_next_days] == [0, 30, 0]
    # Waiting for the rain: no water to give today.
    assert now.zones[0].water_today_mm is None


def test_too_little_rain_does_not_save_a_very_dry_soil():
    # The garden of the issue: far below the wilting point, one rainy day is not enough.
    now = soil_now(garden_today(2, rain_on=(1,)))
    assert now.watering == "water_now"
    assert now.measured_soil_moisture_percent == 2


def test_a_wet_soil_needs_no_water_today():
    now = soil_now(garden_today(52))
    assert now.watering == "no_water_needed"
    assert not now.zones[0].thirsty_today


def test_no_decision_without_a_simulation():
    garden = garden_today(40).model_copy(update={"status": "no_soil_reading", "zones": []})
    assert soil_now(garden) is None


@pytest.mark.asyncio
async def test_a_water_need_question_starts_from_the_real_garden():
    service_sim = make_simulation_service()
    service_sim.simulate.side_effect = lambda _user, _field, request: (
        garden_today(2) if request.irrigation == "none" else watered_today(2)
    )
    ask = make_ask({"intent": "water_need", "days": 7}, RuntimeError("down"))

    result = await WaterQuestionService(service_sim, ask).answer(
        USER_ID, 3, question("Devo annaffiare?", "it")
    )

    # The farmer sees the garden as it is; the watered one only gives today's water.
    assert [call.args[2].irrigation for call in service_sim.simulate.await_args_list] == [
        "none",
        "auto",
    ]
    assert result.scenario.irrigation == "none"
    assert result.soil_now.watering == "water_now"
    assert result.explanation.startswith("Il sensore del suolo segna ora il 2%.")
    assert "annaffia oggi" in result.explanation
    liters = result.soil_now.zones[0].water_today_liters
    assert f"Acqua da dare oggi: Tomate {int(liters)} litri." in result.explanation
    # No sentence about a whole week of watering.
    assert "nei prossimi" not in result.explanation


@pytest.mark.asyncio
async def test_a_garden_that_is_not_thirsty_is_simulated_once():
    service_sim = make_simulation_service()
    service_sim.simulate.side_effect = lambda _user, _field, request: garden_today(52)
    ask = make_ask({"intent": "no_irrigation", "days": 7}, RuntimeError("down"))

    result = await WaterQuestionService(service_sim, ask).answer(USER_ID, 3, question())

    assert service_sim.simulate.await_count == 1
    assert result.soil_now.watering == "no_water_needed"


@pytest.mark.asyncio
async def test_today_goes_to_gemini_as_a_fact():
    service_sim = make_simulation_service()
    service_sim.simulate.side_effect = lambda _user, _field, request: (
        garden_today(2) if request.irrigation == "none" else watered_today(2)
    )
    ask = make_ask({"intent": "water_need", "days": 7}, "Il suolo è al 2%: annaffia oggi.")

    await WaterQuestionService(service_sim, ask).answer(USER_ID, 3, question())

    prompt = ask.prompts[1]
    assert '"watering": "water_now"' in prompt
    assert '"measured_soil_moisture_percent": 2' in prompt
    assert '"water_today_liters": ' in prompt
    assert '"rain_next_days": [' in prompt
    assert "without watering" in prompt
    # The model reasons about the garden, not about how it is calculated.
    assert "never mention a plan" in prompt
    assert "irrigation_plan" not in prompt


@pytest.mark.asyncio
async def test_a_water_and_fertilizer_question_gets_both_answers():
    service_sim = make_simulation_service()
    advice = SimpleNamespace(
        answer=AsyncMock(
            return_value=AdviceResult(
                explanation="Nel nostro market trovi un concime organico.",
                source="gemini",
                advice=GardenAdvice(topic="fertilizer"),
            )
        )
    )
    ask = make_ask(
        {"intent": "water_need", "beyond_water": True, "topic": "fertilizer"},
        RuntimeError("down"),
    )

    result = await WaterQuestionService(service_sim, ask, advice).answer(
        USER_ID, 3, question("Devo annaffiare e che concime uso?", "it")
    )

    advice.answer.assert_awaited_once_with(
        "Devo annaffiare e che concime uso?", "it", 3, "fertilizer", watering_answered=True
    )
    assert result.advice.topic == "fertilizer"
    assert result.explanation.endswith("Nel nostro market trovi un concime organico.")
    # The other part is answered, so the water answer does not send the farmer away.
    assert TEXTS["it"]["beyond_water"] not in result.explanation


def test_rain_days_are_named_from_today():
    now = soil_now(garden_today(40, rain_on=(0, 1)))
    assert [(day.when, day.rain_mm) for day in now.rain_next_days] == [
        ("today", 30),
        ("tomorrow", 30),
        ("day_after_tomorrow", 0),
    ]


def test_big_amounts_are_also_given_in_cubic_meters():
    big = garden_today(2)
    big_zone = big.zones[0].model_copy(update={"area_m2": 40_000.0})
    watered = watered_today(2)
    watered_zone = watered.zones[0].model_copy(update={"area_m2": 40_000.0})
    now = soil_now(
        big.model_copy(update={"zones": [big_zone]}),
        watered.model_copy(update={"zones": [watered_zone]}),
    )
    [zone] = now.zones
    assert zone.water_today_m3 == round(zone.water_today_liters / 1000, 1)
    assert now.water_today_total_m3 == zone.water_today_m3
    # A small garden (or a garden that is not so dry) keeps liters only.
    assert soil_now(garden_today(40), watered_today(40)).zones[0].water_today_m3 is None


def test_facts_write_whole_numbers_without_decimals():
    garden = garden_today(0)
    facts = build_facts("q", "water_need", garden, None, now=soil_now(garden))
    assert facts["now"]["measured_soil_moisture_percent"] == 0
    assert isinstance(facts["now"]["measured_soil_moisture_percent"], int)
    assert '"measured_soil_moisture_percent": 0,' in json.dumps(facts, default=str)


def test_explain_prompt_has_only_the_rules_that_apply():
    garden = garden_today(40)
    plain = build_explain_prompt(build_facts("q", "water_need", garden, None), "it")
    assert "another message" not in plain
    assert "answered right after your text" not in plain
    assert "simulated data" not in plain

    beyond = build_explain_prompt(build_facts("q", "water_need", garden, None, True), "it")
    assert "another message" in beyond
    other = build_explain_prompt(
        build_facts("q", "water_need", garden, None, other_part_answered=True), "it"
    )
    assert "answered right after your text" in other
    assert "another message" not in other
