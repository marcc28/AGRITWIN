"""Answer a what-if water question about a garden.

1. Gemini reads the question and returns the arguments of the water simulation as JSON
   (intent, days, amount, interval). The arguments are validated by the same model as
   the simulation route. If Gemini fails, a keyword reading of the question is used.
2. The backend runs the FAO-56 simulation. For the rain question it runs twice, with
   and without the forecast rain, and compares the irrigation needed.
3. Gemini explains the result in the user's language from the calculated numbers only.
   Every number in its text must be one of those numbers: otherwise, or if Gemini
   fails, the backend writes the explanation from a fixed template with the same
   numbers. The model never decides a moisture value.

A question about the garden that is not a water simulation (how it is going, fertilizer,
pests, the photo diagnoses...) is answered by ``GardenAdviceService`` from the garden data.
"""

import asyncio
import json
import logging
import os
import re
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass
from datetime import date
from typing import Any
from uuid import UUID

from google import genai

from models.water_question import (
    RainComparison,
    RainDay,
    SoilNow,
    WaterQuestionRequest,
    WaterQuestionResponse,
    ZoneNow,
)
from models.water_simulation import WaterSimulationRequest, WaterSimulationResponse
from prompts.water_question_prompt import INTENTS, build_explain_prompt, build_interpret_prompt
from services.crop_water_params import normalize
from services.garden_advice_service import GardenAdviceService
from services.water_forecast_service import MAX_SIMULATION_DAYS
from services.water_simulation_service import WaterSimulationService

logger = logging.getLogger(__name__)

GEMINI_TIMEOUT_SECONDS = 30
MAX_EXPLANATION_CHARS = 1200
# A number in the explanation may differ from a calculated one by this much (rounding).
NUMBER_TOLERANCE = 0.051
# Beyond this many days the forecast is less reliable.
RELIABLE_FORECAST_DAYS = 7

DEFAULT_DAYS = {
    "water_need": 7,
    "no_irrigation": 10,
    "rain_vs_irrigation": 7,
    "fixed_irrigation": 7,
}
DEFAULT_FIXED_AMOUNT_MM = 10.0
DEFAULT_FIXED_EVERY_DAYS = 2

AskModel = Callable[[str], Awaitable[str]]


@dataclass(frozen=True)
class Interpretation:
    intent: str
    days: int | None = None
    amount_mm: float | None = None
    every_days: int | None = None
    # The question also asks something that is not simulated (planting, harvest...).
    beyond_water: bool = False
    # Only for garden_advice: "fertilizer", "pests" or "general".
    topic: str | None = None


async def ask_gemini(prompt: str) -> str:
    """One Gemini call with the model and key used by the other AI features."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("MODEL_USE_IN_RECOMENDATION", "").strip()
    if not api_key or not model:
        raise RuntimeError("Gemini is not configured")
    client = genai.Client(api_key=api_key)
    response = await asyncio.wait_for(
        client.aio.interactions.create(
            model=model,
            input=prompt,
            generation_config={"temperature": 0.1, "max_output_tokens": 800},
        ),
        timeout=GEMINI_TIMEOUT_SECONDS,
    )
    text = response.output_text
    if not text:
        raise RuntimeError("Gemini returned an empty response")
    return text


# 1. Reading the question -------------------------------------------------------------


def json_object(raw: str) -> dict:
    """The JSON object in the model answer, even inside a code fence or a sentence."""
    text = raw.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fenced:
        text = fenced.group(1).strip()
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("No JSON object in the answer")
    # Text between the first "{" and the last "}" can only be an object or invalid.
    return json.loads(text[start : end + 1])


def _positive_number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value) if value > 0 else None


def parse_interpretation(raw: str) -> Interpretation:
    data = json_object(raw)
    intent = data.get("intent")
    if intent not in INTENTS:
        raise ValueError(f"Unknown intent: {intent!r}")
    days = _positive_number(data.get("days"))
    every = _positive_number(data.get("every_days"))
    return Interpretation(
        intent=intent,
        days=int(round(days)) if days else None,
        amount_mm=_positive_number(data.get("amount_mm")),
        every_days=int(round(every)) if every else None,
        beyond_water=data.get("beyond_water") is True,
        topic=data.get("topic") if data.get("topic") in ADVICE_TOPICS else None,
    )


_NO_IRRIGATION = re.compile(
    r"(without|no|not|don't|dont|sin|sense|senza|non)\s+(\w+\s+)?(irrig|water|reg|rieg|innaff|annaff|bagn)",
    re.IGNORECASE,
)
_RAIN = re.compile(r"\b(rain|lluvia|lloviendo|llueve|pluja|plou|pioggia|piove)", re.IGNORECASE)
_WATER = re.compile(
    r"(water|irrig|agua|regar|riego|aigua|reg|acqua|innaff|humedad|humitat|umidit|moisture)",
    re.IGNORECASE,
)
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
ADVICE_TOPICS = ("fertilizer", "pests", "general")
# Questions about the garden that are not a water simulation: advice, how it is going,
# crops, photos, fertilizer, pests, harvest, products.
_ADVICE = re.compile(
    r"(consigl|consej|consell|advice|advis|recomm|recomien|recoman|raccomand|suggest|"
    r"sugier|suggeri|how is|how are|how's|come sta|come va|andament|como va|como esta|"
    r"com va|com esta|garden going|status|"
    r"foto|photo|diagnos|malatt|enferm|malalt|disease|parassit|plaga|pest|insect|fung|"
    r"concim|fertili|abon|adob|compost|humus|raccolt|cosecha|collita|harvest|"
    r"pianto|piantare|planto|plantar|plant |semin|sembr|sow|prodott|producto|product|"
    r"compr|buy|store|negozio|tienda|botiga|market|mercat|mercado)",
    re.IGNORECASE,
)
# Parts of a question that a soil water simulation cannot answer: planting or sowing,
# growth, harvest, fertilizer, pests and prices. Verbs only, because "plants" and
# "piante" also name the plants whose water is simulated.
_BEYOND_WATER = re.compile(
    r"\b(pianto|piantare|piantassi|semino|seminare|planto|plantar|plantase|"
    r"siembro|sembrar|i plant|and plant|then plant|planting|to plant|sow|sowing|"
    r"raccolt|raccogli|cosecha|collita|harvest|yield|rese|"
    r"cresc|crece|crecer|creix|grow|"
    r"concim|fertili|abon|adob|parassit|plaga|pest|prezz|precio|preu|price)",
    re.IGNORECASE,
)


_DAY_WORDS = r"(?:days?|dias?|dies|giorn[oi])"
_WEEK_WORDS = r"(?:weeks?|semanas?|setman(?:a|es)|settiman[ae])"
_NUMBER_WORDS = {
    "a": 1,
    "one": 1,
    "un": 1,
    "una": 1,
    "uno": 1,
    "two": 2,
    "dos": 2,
    "dues": 2,
    "due": 2,
    "three": 3,
    "tres": 3,
    "tre": 3,
}
_COUNT = r"(\d+|" + "|".join(_NUMBER_WORDS) + r")"
_DAYS_PERIOD = re.compile(rf"\b{_COUNT}\s+{_DAY_WORDS}\b")
_WEEKS_PERIOD = re.compile(rf"\b{_COUNT}\s+{_WEEK_WORDS}\b")
_FORTNIGHT = re.compile(r"\b(fortnight|quince dias|quinze dies|quindici giorni)\b")
# "next week", "la semana que viene", "la setmana vinent", "la prossima settimana"
_SINGLE_WEEK = re.compile(rf"\b{_WEEK_WORDS}\b")


def _count(value: str) -> int:
    return int(value) if value.isdigit() else _NUMBER_WORDS[value]


def guess_days(question: str) -> int | None:
    """Days asked in the question: "10 dies" is 10, "2 settimane" is 14, "next week" is 7.

    Periods longer than the forecast are cut to its last day.
    """
    text = normalize(question)
    days = None
    if match := _DAYS_PERIOD.search(text):
        days = _count(match.group(1))
    elif match := _WEEKS_PERIOD.search(text):
        days = _count(match.group(1)) * 7
    elif _FORTNIGHT.search(text):
        days = 14
    elif _SINGLE_WEEK.search(text):
        days = 7
    elif numbers := re.findall(r"\d+", text):
        days = int(numbers[0])
    if not days:
        return None
    return min(days, MAX_SIMULATION_DAYS)


def guess_interpretation(question: str) -> Interpretation:
    """Keyword reading of the question, used when Gemini is not available."""
    days = guess_days(question)
    beyond = bool(_BEYOND_WATER.search(question))
    if _NO_IRRIGATION.search(question):
        return Interpretation("no_irrigation", days=days, beyond_water=beyond)
    if _RAIN.search(question):
        return Interpretation("rain_vs_irrigation", days=days, beyond_water=beyond)
    if _WATER.search(question):
        return Interpretation("water_need", days=days, beyond_water=beyond)
    if _ADVICE.search(normalize(question)):
        return Interpretation("garden_advice")
    return Interpretation("unsupported")


def scenario_for(interpretation: Interpretation) -> WaterSimulationRequest:
    intent = interpretation.intent
    days = interpretation.days or DEFAULT_DAYS[intent]
    days = max(1, min(days, MAX_SIMULATION_DAYS))
    if intent == "no_irrigation":
        return WaterSimulationRequest(days=days, irrigation="none")
    if intent == "fixed_irrigation":
        amount = min(interpretation.amount_mm or DEFAULT_FIXED_AMOUNT_MM, 100.0)
        every = interpretation.every_days or DEFAULT_FIXED_EVERY_DAYS
        every = max(1, min(every, MAX_SIMULATION_DAYS))
        return WaterSimulationRequest(
            days=days, irrigation="fixed", amount_mm=amount, every_days=every
        )
    if intent == "water_need":
        # The garden as it is, with the rain of the forecast: the water to give is
        # worked out apart (see soil_now), so the farmer sees the real thirst.
        return WaterSimulationRequest(days=days, irrigation="none")
    return WaterSimulationRequest(days=days, irrigation="auto")


# 2. Facts for the explanation ---------------------------------------------------------

# A thirsty garden can wait for the rain only if the rain ends the thirst this soon.
RAIN_RESCUE_DAYS = 2


# Days of rain the farmer is told about: the forecast starts today.
RAIN_DAY_NAMES = ("today", "tomorrow", "day_after_tomorrow")
# From this many liters an amount is also given in cubic meters.
CUBIC_METERS_FROM_LITERS = 10_000


def _cubic_meters(liters: float | None) -> float | None:
    if liters is None or liters < CUBIC_METERS_FROM_LITERS:
        return None
    return _round(liters / 1000)


def _plain(value):
    """Whole floats as integers in the facts, so the model writes 0 % and not 0.0 %."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {key: _plain(item) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return [_plain(item) for item in value]
    return value


def _round(value: float | None, digits: int = 1) -> float | None:
    if value is None:
        return None
    rounded = round(value, digits)
    return int(rounded) if float(rounded).is_integer() else rounded


def soil_now(
    without_irrigation: WaterSimulationResponse,
    watered: WaterSimulationResponse | None = None,
) -> SoilNow | None:
    """
    The real situation of today, decided by the backend from the soil reading and
    the simulation without irrigation: whether to water today, to wait for the rain
    or not to water. When the garden must be watered, `watered` (the same garden
    watered whenever the plants are thirsty) gives the water to bring today.
    The model only explains it.
    """
    if without_irrigation.status != "ok" or not without_irrigation.zones:
        return None
    zones = [zone for zone in without_irrigation.zones if zone.days]
    thirsty = [zone for zone in zones if zone.days[0].water_stress]
    days = zones[0].days if zones else []
    if not thirsty:
        watering = "no_water_needed"
    elif all(
        any(not day.water_stress for day in zone.days[1 : RAIN_RESCUE_DAYS + 1]) for zone in thirsty
    ):
        watering = "rain_expected"
    else:
        watering = "water_now"

    today_water = {}
    if watering == "water_now" and watered is not None and watered.status == "ok":
        for zone in watered.zones:
            if zone.days and zone.days[0].irrigation_mm > 0:
                mm = zone.days[0].irrigation_mm
                liters = mm * zone.area_m2 if zone.area_m2 is not None else None
                today_water[zone.zone_id] = (_round(mm), _round(liters, 0))

    now_zones = []
    for zone in zones:
        mm, liters = today_water.get(zone.zone_id, (None, None))
        now_zones.append(
            ZoneNow(
                zone=zone.zone_name,
                crop=zone.crop_name,
                thirsty_today=zone.days[0].water_stress,
                water_today_mm=mm,
                water_today_liters=liters,
                water_today_m3=_cubic_meters(liters),
            )
        )
    all_liters = [zone.water_today_liters for zone in now_zones if zone.water_today_mm]
    total_liters = _round(sum(all_liters), 0) if all_liters and None not in all_liters else None
    reading = without_irrigation.soil_reading
    return SoilNow(
        measured_soil_moisture_percent=_round(reading.soil_moisture_percent) if reading else None,
        watering=watering,
        rain_next_days=[
            RainDay(
                date=day.date,
                when=when,
                rain_mm=_round(day.rain_mm),
                rain_probability_percent=day.rain_probability_percent,
            )
            for day, when in zip(days, RAIN_DAY_NAMES, strict=False)
        ],
        rain_next_2_days_mm=_round(sum(day.rain_mm for day in days[:RAIN_RESCUE_DAYS])),
        zones=now_zones,
        water_today_total_liters=total_liters,
        water_today_total_m3=_cubic_meters(total_liters),
    )


def _sum(values: Iterable[float | None]) -> float | None:
    values = list(values)
    if any(value is None for value in values):
        return None
    return round(sum(values), 1)


def rain_comparison(
    with_rain: WaterSimulationResponse, without_rain: WaterSimulationResponse
) -> RainComparison:
    with_mm = round(sum(zone.total_irrigation_mm for zone in with_rain.zones), 1)
    without_mm = round(sum(zone.total_irrigation_mm for zone in without_rain.zones), 1)
    with_l = _sum(zone.total_irrigation_liters for zone in with_rain.zones)
    without_l = _sum(zone.total_irrigation_liters for zone in without_rain.zones)
    saved = round(without_l - with_l, 1) if with_l is not None and without_l is not None else None
    return RainComparison(
        irrigation_with_rain_mm=with_mm,
        irrigation_without_rain_mm=without_mm,
        irrigation_with_rain_liters=with_l,
        irrigation_without_rain_liters=without_l,
        saved_liters=saved,
        rain_replaces_irrigation=with_mm == 0 and without_mm > 0,
    )


# What the days of the simulation show, in words for the model (never a "plan").
SIMULATED_AS = {
    "none": "the garden as it is, without watering, with the rain of the forecast",
    "fixed": "the garden watered as the farmer said",
    "auto": "the garden watered each time the plants get thirsty",
}


def _zone_facts(zone, irrigation: str) -> dict:
    facts = {
        "zone": zone.zone_name,
        "crop": zone.crop_name,
        "start_soil_moisture_percent": _round(zone.initial_soil_moisture_percent),
        "end_soil_moisture_percent": _round(zone.final_soil_moisture_percent),
        "lowest_soil_moisture_percent": _round(
            min(
                (day.soil_moisture_percent for day in zone.days),
                default=zone.final_soil_moisture_percent,
            )
        ),
        "thirsty_days": zone.stress_days,
        "first_thirsty_date": zone.first_stress_date,
    }
    if irrigation != "none":
        facts["water_given_mm"] = _round(zone.total_irrigation_mm)
        facts["water_given_liters"] = _round(zone.total_irrigation_liters, 0)

    return facts


def build_facts(
    question: str,
    intent: str,
    simulation: WaterSimulationResponse,
    comparison: RainComparison | None,
    beyond_water: bool = False,
    now: SoilNow | None = None,
    other_part_answered: bool = False,
) -> dict:
    scenario = simulation.scenario
    first_days = simulation.zones[0].days if simulation.zones else []
    facts: dict[str, Any] = {
        "question": question,
        "intent": intent,
        "forecast_days": len(first_days),
        "first_day": first_days[0].date if first_days else None,
        "last_day": first_days[-1].date if first_days else None,
        "simulated_data": simulation.simulated_data,
        "days_simulated_as": SIMULATED_AS[scenario.irrigation],
        "forecast_rain_mm": _round(sum(day.rain_mm for day in first_days)),
        "zones": [_zone_facts(zone, scenario.irrigation) for zone in simulation.zones],
    }
    if scenario.irrigation == "fixed":
        facts["irrigation_amount_mm"] = scenario.amount_mm
        facts["irrigation_every_days"] = scenario.every_days
    if comparison is not None:
        facts["rain_comparison"] = {
            key: _round(value, 0) if key.endswith("_liters") else value
            for key, value in comparison.model_dump().items()
        }
    if beyond_water:
        facts["beyond_water"] = True
    if other_part_answered:
        facts["other_part_answered_separately"] = True
    if now is not None:
        facts["now"] = {**now.model_dump(), "rain_window_days": RAIN_RESCUE_DAYS}
    return _plain(facts)


# 3. Number check ----------------------------------------------------------------------


def _collect_numbers(value: Any, numbers: set[float]) -> None:
    if isinstance(value, bool) or value is None:
        return
    if isinstance(value, int | float):
        numbers.update({float(value), float(round(value)), round(float(value), 1)})
    elif isinstance(value, date):
        numbers.update({float(value.year), float(value.month), float(value.day)})
    elif isinstance(value, str):
        try:
            _collect_numbers(date.fromisoformat(value), numbers)
        except ValueError:
            for token in _NUMBER.findall(value):
                for number in _token_values(token):
                    numbers.add(number)
    elif isinstance(value, dict):
        for item in value.values():
            _collect_numbers(item, numbers)
    elif isinstance(value, list | tuple):
        for item in value:
            _collect_numbers(item, numbers)


def allowed_numbers(facts: dict) -> set[float]:
    numbers: set[float] = set()
    _collect_numbers(facts, numbers)
    return numbers


def _token_values(token: str) -> set[float]:
    """Possible values of a written number: 12,5 / 12.5 / 1.234,5 / 1,234.5."""
    values = set()
    separators = re.findall(r"[.,]", token)
    digits = re.sub(r"[.,]", "", token)
    values.add(float(digits))  # every separator is a thousands separator
    if len(separators) == 1:
        values.add(float(token.replace(",", ".")))
    elif separators:
        last = max(token.rfind("."), token.rfind(","))
        whole = re.sub(r"[.,]", "", token[:last])
        values.add(float(f"{whole}.{token[last + 1 :]}"))
    return values


def uses_only_known_numbers(text: str, facts: dict) -> bool:
    allowed = allowed_numbers(facts)
    for token in _NUMBER.findall(text):
        candidates = _token_values(token)
        if not any(abs(c - a) <= NUMBER_TOLERANCE for c in candidates for a in allowed):
            return False
    return True


# 4. Template explanation --------------------------------------------------------------

TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "now_amount": "Water to give today: {amounts}.",
        "need": "{zone} ({crop}): in the next {days} days it needs {mm} mm of water{liters}.",
        "need_none": "{zone} ({crop}): in the next {days} days it does not need irrigation.",
        "liters": " ({liters} litres)",
        "dry": "{zone} ({crop}): without irrigation the soil moisture goes from {start}% to "
        "{end}% in {days} days",
        "stress": "; the plant is short of water from {date}.",
        "no_stress": "; the plant is not short of water.",
        "fixed": "{zone} ({crop}): with {amount} mm every {every} days the soil moisture "
        "ends at {end}%",
        "rain": "With the forecast rain the garden needs {with_} of irrigation, without "
        "rain {without}.",
        "rain_replaces": " The forecast rain replaces the irrigation.",
        "rain_saves": " The rain saves {saved}.",
        "mm": "{value} mm",
        "litres": "{value} litres",
        "simulated": "The starting moisture comes from simulated data.",
        "beyond_water": "The other part of your question is not a water simulation: "
        "ask it in another message and I will answer it from your garden data.",
        "horizon": "The last days of the forecast are less reliable.",
        "no_location": "This garden has no location, so its forecast cannot be read.",
        "no_crop_zone": "This garden has no planted crop to simulate.",
        "now_reading": "The soil sensor reads {soil}% now.",
        "now_water_now": "The plants are thirsty today ({zones}) and the rain of the next 2 days is not enough: water today, early in the morning or in the evening.",
        "now_rain_expected": "The plants are thirsty today ({zones}), but {rain} mm of rain in the next 2 days will be enough: you can wait for the rain.",
        "now_no_water_needed": "Today the plants have enough water: there is no need to water now.",
        "no_soil_reading": "This garden has no soil reading from the last 72 hours, so it "
        "cannot be simulated.",
        "unsupported": "I can answer questions about this garden: how much water it "
        "needs, what happens without irrigation, whether the rain replaces irrigation, "
        "and advice on its crops, fertilizer, pests or the photo diagnoses.",
    },
    "es": {
        "now_amount": "Agua para dar hoy: {amounts}.",
        "need": "{zone} ({crop}): en los próximos {days} días necesita {mm} mm de agua{liters}.",
        "need_none": "{zone} ({crop}): en los próximos {days} días no necesita riego.",
        "liters": " ({liters} litros)",
        "dry": "{zone} ({crop}): sin regar, la humedad del suelo pasa del {start}% al {end}% "
        "en {days} días",
        "stress": "; la planta sufre falta de agua desde el {date}.",
        "no_stress": "; la planta no sufre falta de agua.",
        "fixed": "{zone} ({crop}): con {amount} mm cada {every} días la humedad del suelo "
        "termina en el {end}%",
        "rain": "Con la lluvia prevista el huerto necesita {with_} de riego; sin lluvia, "
        "{without}.",
        "rain_replaces": " La lluvia prevista sustituye el riego.",
        "rain_saves": " La lluvia ahorra {saved}.",
        "mm": "{value} mm",
        "litres": "{value} litros",
        "simulated": "La humedad inicial viene de datos simulados.",
        "beyond_water": "La otra parte de tu pregunta no es una simulación del agua: "
        "pregúntamela en otro mensaje y te responderé con los datos de tu huerto.",
        "horizon": "Los últimos días de la previsión son menos fiables.",
        "no_location": "Este huerto no tiene ubicación, así que no se puede leer su previsión.",
        "no_crop_zone": "Este huerto no tiene ningún cultivo plantado que simular.",
        "now_reading": "El sensor del suelo marca ahora un {soil}%.",
        "now_water_now": "Hoy las plantas tienen sed ({zones}) y la lluvia de los próximos 2 días no basta: riega hoy, temprano por la mañana o por la tarde.",
        "now_rain_expected": "Hoy las plantas tienen sed ({zones}), pero bastarán los {rain} mm de lluvia de los próximos 2 días: puedes esperar a la lluvia.",
        "now_no_water_needed": "Hoy las plantas tienen agua suficiente: ahora no hace falta regar.",
        "no_soil_reading": "Este huerto no tiene lecturas del suelo de las últimas 72 horas, "
        "así que no se puede simular.",
        "unsupported": "Puedo responder preguntas sobre este huerto: cuánta agua necesita, "
        "qué pasa si no se riega, si la lluvia sustituye el riego, y consejos sobre sus "
        "cultivos, el abono, las plagas o los diagnósticos por foto.",
    },
    "ca": {
        "now_amount": "Aigua per donar avui: {amounts}.",
        "need": "{zone} ({crop}): en els propers {days} dies necessita {mm} mm d'aigua{liters}.",
        "need_none": "{zone} ({crop}): en els propers {days} dies no necessita reg.",
        "liters": " ({liters} litres)",
        "dry": "{zone} ({crop}): sense regar, la humitat del sòl passa del {start}% al {end}% "
        "en {days} dies",
        "stress": "; la planta pateix manca d'aigua des del {date}.",
        "no_stress": "; la planta no pateix manca d'aigua.",
        "fixed": "{zone} ({crop}): amb {amount} mm cada {every} dies la humitat del sòl "
        "acaba al {end}%",
        "rain": "Amb la pluja prevista l'hort necessita {with_} de reg; sense pluja, {without}.",
        "rain_replaces": " La pluja prevista substitueix el reg.",
        "rain_saves": " La pluja estalvia {saved}.",
        "mm": "{value} mm",
        "litres": "{value} litres",
        "simulated": "La humitat inicial ve de dades simulades.",
        "beyond_water": "L'altra part de la teva pregunta no és una simulació de l'aigua: "
        "pregunta-me-la en un altre missatge i et respondré amb les dades del teu hort.",
        "horizon": "Els últims dies de la previsió són menys fiables.",
        "no_location": "Aquest hort no té ubicació, així que no se'n pot llegir la previsió.",
        "no_crop_zone": "Aquest hort no té cap cultiu plantat per simular.",
        "now_reading": "El sensor del sòl marca ara un {soil}%.",
        "now_water_now": "Avui les plantes tenen set ({zones}) i la pluja dels propers 2 dies no n'hi ha prou: rega avui, a primera hora del matí o al vespre.",
        "now_rain_expected": "Avui les plantes tenen set ({zones}), però n'hi haurà prou amb els {rain} mm de pluja dels propers 2 dies: pots esperar la pluja.",
        "now_no_water_needed": "Avui les plantes tenen prou aigua: ara no cal regar.",
        "no_soil_reading": "Aquest hort no té lectures del sòl de les últimes 72 hores, així "
        "que no es pot simular.",
        "unsupported": "Puc respondre preguntes sobre aquest hort: quanta aigua necessita, "
        "què passa si no es rega, si la pluja substitueix el reg, i consells sobre els "
        "cultius, l'adob, les plagues o els diagnòstics per foto.",
    },
    "it": {
        "now_amount": "Acqua da dare oggi: {amounts}.",
        "need": "{zone} ({crop}): nei prossimi {days} giorni servono {mm} mm di acqua{liters}.",
        "need_none": "{zone} ({crop}): nei prossimi {days} giorni non serve irrigare.",
        "liters": " ({liters} litri)",
        "dry": "{zone} ({crop}): senza irrigare l'umidità del suolo passa dal {start}% al "
        "{end}% in {days} giorni",
        "stress": "; la pianta va in stress idrico dal {date}.",
        "no_stress": "; la pianta non va in stress idrico.",
        "fixed": "{zone} ({crop}): con {amount} mm ogni {every} giorni l'umidità del suolo "
        "finisce al {end}%",
        "rain": "Con la pioggia prevista l'orto ha bisogno di {with_} di irrigazione; senza "
        "pioggia, {without}.",
        "rain_replaces": " La pioggia prevista sostituisce l'irrigazione.",
        "rain_saves": " La pioggia fa risparmiare {saved}.",
        "mm": "{value} mm",
        "litres": "{value} litri",
        "simulated": "L'umidità di partenza viene da dati simulati.",
        "beyond_water": "L'altra parte della tua domanda non è una simulazione dell'acqua: "
        "chiedimela in un altro messaggio e ti rispondo con i dati del tuo orto.",
        "horizon": "Gli ultimi giorni della previsione sono meno affidabili.",
        "no_location": "Questo orto non ha una posizione, quindi non si può leggere la previsione.",
        "no_crop_zone": "Questo orto non ha nessuna coltura piantata da simulare.",
        "now_reading": "Il sensore del suolo segna ora il {soil}%.",
        "now_water_now": "Oggi le piante hanno sete ({zones}) e la pioggia dei prossimi 2 giorni non basta: annaffia oggi, al mattino presto o alla sera.",
        "now_rain_expected": "Oggi le piante hanno sete ({zones}), ma basteranno i {rain} mm di pioggia dei prossimi 2 giorni: puoi aspettare la pioggia.",
        "now_no_water_needed": "Oggi le piante hanno acqua a sufficienza: ora non serve annaffiare.",
        "no_soil_reading": "Questo orto non ha letture del suolo nelle ultime 72 ore, quindi "
        "non si può simulare.",
        "unsupported": "Posso rispondere a domande su questo orto: quanta acqua serve, "
        "cosa succede se non si irriga, se la pioggia sostituisce l'irrigazione, e consigli "
        "su colture, concime, parassiti o diagnosi da foto.",
    },
}


def number(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else f"{value:.1f}"


def _amount(texts: dict[str, str], liters: float | None, mm: float) -> str:
    if liters is not None:
        # Whole liters: nobody measures a tenth of a liter in a garden.
        return texts["litres"].format(value=number(round(liters)))
    return texts["mm"].format(value=number(mm))


def _zone_sentence(texts: dict[str, str], intent: str, zone, days: int, scenario) -> str:
    names = {"zone": zone.zone_name, "crop": zone.crop_name, "days": days}
    if intent == "no_irrigation" or intent == "fixed_irrigation":
        if intent == "no_irrigation":
            start = texts["dry"].format(
                start=number(zone.initial_soil_moisture_percent),
                end=number(zone.final_soil_moisture_percent),
                **names,
            )
        else:
            start = texts["fixed"].format(
                amount=number(scenario.amount_mm),
                every=scenario.every_days,
                end=number(zone.final_soil_moisture_percent),
                **names,
            )
        if zone.first_stress_date:
            return start + texts["stress"].format(date=zone.first_stress_date.isoformat())
        return start + texts["no_stress"]
    if zone.total_irrigation_mm <= 0:
        return texts["need_none"].format(**names)
    liters = (
        texts["liters"].format(liters=number(round(zone.total_irrigation_liters)))
        if zone.total_irrigation_liters is not None
        else ""
    )
    return texts["need"].format(mm=number(zone.total_irrigation_mm), liters=liters, **names)


def template_explanation(
    intent: str,
    language: str,
    simulation: WaterSimulationResponse | None,
    comparison: RainComparison | None = None,
    beyond_water: bool = False,
    now: SoilNow | None = None,
) -> str:
    texts = TEXTS.get(language, TEXTS["en"])
    if intent == "unsupported" or simulation is None:
        return texts["unsupported"]
    if simulation.status != "ok":
        return texts[simulation.status]

    days = len(simulation.zones[0].days) if simulation.zones else simulation.scenario.days
    sentences: list[str] = []
    if now is not None:
        # The real situation first, then what the simulation adds.
        if now.measured_soil_moisture_percent is not None:
            sentences.append(
                texts["now_reading"].format(soil=number(now.measured_soil_moisture_percent))
            )
        sentences.append(
            texts[f"now_{now.watering}"].format(
                zones=", ".join(zone.crop for zone in now.zones if zone.thirsty_today),
                rain=number(now.rain_next_2_days_mm),
            )
        )
        given = [zone for zone in now.zones if zone.water_today_mm]
        if given:
            sentences.append(
                texts["now_amount"].format(
                    amounts=", ".join(
                        f"{zone.crop} "
                        + _amount(texts, zone.water_today_liters, zone.water_today_mm)
                        for zone in given
                    )
                )
            )
    if comparison is not None:
        sentence = texts["rain"].format(
            with_=_amount(
                texts, comparison.irrigation_with_rain_liters, comparison.irrigation_with_rain_mm
            ),
            without=_amount(
                texts,
                comparison.irrigation_without_rain_liters,
                comparison.irrigation_without_rain_mm,
            ),
        )
        if comparison.rain_replaces_irrigation:
            sentence += texts["rain_replaces"]
        elif comparison.saved_liters:
            sentence += texts["rain_saves"].format(
                saved=texts["litres"].format(value=number(round(comparison.saved_liters)))
            )
        sentences.append(sentence)
    elif not (intent == "water_need" and now is not None):
        # For "do I need to water?" today's sentences above are the answer.
        sentences.extend(
            _zone_sentence(texts, intent, zone, days, simulation.scenario)
            for zone in simulation.zones
        )
    if beyond_water:
        sentences.append(texts["beyond_water"])
    if simulation.simulated_data:
        sentences.append(texts["simulated"])
    if days > RELIABLE_FORECAST_DAYS:
        sentences.append(texts["horizon"])
    return " ".join(sentences)


# 5. The service -----------------------------------------------------------------------


class WaterQuestionService:
    def __init__(
        self,
        simulation: WaterSimulationService,
        ask: AskModel = ask_gemini,
        advice: GardenAdviceService | None = None,
    ):
        self._simulation = simulation
        self._ask = ask
        self._advice = advice

    async def _interpret(self, question: str) -> Interpretation:
        try:
            raw = await self._ask(build_interpret_prompt(question, MAX_SIMULATION_DAYS))
            return parse_interpretation(raw)
        except Exception:
            logger.warning("Gemini could not read the water question; using keywords")
            return guess_interpretation(question)

    async def _explain(self, facts: dict, language: str) -> str | None:
        """Gemini's explanation, or None if it fails or writes an unknown number."""
        try:
            text = (await self._ask(build_explain_prompt(facts, language))).strip()
        except Exception:
            logger.warning("Gemini could not explain the water simulation")
            return None
        if not text or len(text) > MAX_EXPLANATION_CHARS:
            return None
        if not uses_only_known_numbers(text, facts):
            logger.warning("Gemini wrote a number that is not in the simulation; not used")
            return None
        return text

    async def _today(
        self,
        user_id: UUID,
        field_id: int,
        scenario: WaterSimulationRequest,
        simulation: WaterSimulationResponse,
    ) -> SoilNow | None:
        """
        Today's decision always comes from the garden as it is, without the watering
        the question may add; the water to give today from the garden watered each
        time the plants get thirsty.
        """
        days = max(scenario.days, RAIN_RESCUE_DAYS + 1)
        garden = simulation
        if scenario.irrigation != "none" or scenario.ignore_rain or scenario.days < days:
            garden = await self._simulation.simulate(
                user_id, field_id, WaterSimulationRequest(days=days, irrigation="none")
            )
        if garden.status != "ok":
            return None
        watered = None
        if any(zone.days and zone.days[0].water_stress for zone in garden.zones):
            watered = simulation
            if scenario.irrigation != "auto" or scenario.ignore_rain:
                watered = await self._simulation.simulate(
                    user_id, field_id, WaterSimulationRequest(days=days, irrigation="auto")
                )
        return soil_now(garden, watered)

    async def answer(
        self, user_id: UUID, field_id: int, request: WaterQuestionRequest
    ) -> WaterQuestionResponse:
        interpretation = await self._interpret(request.question)

        def response(**values) -> WaterQuestionResponse:
            return WaterQuestionResponse(
                question=request.question,
                language=request.lang,
                intent=interpretation.intent,
                **values,
            )

        if interpretation.intent == "garden_advice" and self._advice is not None:
            await self._simulation.ensure_field_of_user(user_id, field_id)
            result = await self._advice.answer(
                request.question, request.lang, field_id, interpretation.topic
            )
            return response(
                explanation_source=result.source,
                explanation=result.explanation,
                advice=result.advice,
            )

        if interpretation.intent in ("garden_advice", "unsupported"):
            # Still checks that the garden is the user's own.
            await self._simulation.ensure_field_of_user(user_id, field_id)
            return response(
                explanation_source="template",
                explanation=template_explanation("unsupported", request.lang, None),
            )

        scenario = scenario_for(interpretation)
        simulation = await self._simulation.simulate(user_id, field_id, scenario)

        comparison = None
        if interpretation.intent == "rain_vs_irrigation" and simulation.status == "ok":
            dry = await self._simulation.simulate(
                user_id, field_id, scenario.model_copy(update={"ignore_rain": True})
            )
            if dry.status == "ok":
                comparison = rain_comparison(simulation, dry)

        now = None
        if simulation.status == "ok":
            now = await self._today(user_id, field_id, scenario, simulation)

        # A question with a part beyond water (fertilizer, pests...) gets that part
        # answered from the garden data, after the water answer.
        advice = None
        if interpretation.beyond_water and self._advice is not None:
            advice = await self._advice.answer(
                request.question,
                request.lang,
                field_id,
                interpretation.topic,
                watering_answered=True,
            )
        beyond_water = interpretation.beyond_water and advice is None

        explanation, source = None, "template"
        if simulation.status == "ok":
            facts = build_facts(
                request.question,
                interpretation.intent,
                simulation,
                comparison,
                beyond_water,
                now,
                other_part_answered=advice is not None,
            )
            explanation = await self._explain(facts, request.lang)
            source = "gemini" if explanation else "template"
        if explanation is None:
            explanation = template_explanation(
                interpretation.intent,
                request.lang,
                simulation,
                comparison,
                beyond_water,
                now,
            )
        if advice is not None:
            explanation = f"{explanation}\n\n{advice.explanation}"
        return response(
            explanation_source=source,
            explanation=explanation,
            scenario=scenario,
            simulation=simulation,
            rain_comparison=comparison,
            soil_now=now,
            advice=advice.advice if advice is not None else None,
        )
