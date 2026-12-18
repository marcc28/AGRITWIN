"""Garden advice for the garden chat: answers from the user's own data.

Retrieval-augmented answer, with the database as the knowledge source:
1. The backend reads a short summary of the garden (zones and crops, latest sensor
   reading, last photo diagnoses, tasks, rain of the next days) with plain SQL queries,
   and decides itself what the soil needs (dry, rain coming, wet): the model only
   explains it, it never judges a number on its own.
2. For fertilizer or pest questions it finds up to 3 products of our market with a
   keyword search, without any model.
3. One Gemini call answers from that summary only and may pick one of the given
   products by id. If Gemini fails, the backend writes the answer from a template
   with the same data.
"""

import logging
import re
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import (
    ConteMercat,
    Crop,
    Device,
    Field,
    FieldCrop,
    GardenTask,
    PlantDiagnosisRecord,
    Telemetry,
    Zone,
)
from models.water_question import AdviceProduct, GardenAdvice
from prompts.garden_advice_prompt import build_advice_prompt
from services.crop_water_params import normalize

logger = logging.getLogger(__name__)

# Limits that keep the prompt to a few thousand tokens.
MAX_ZONES = 8
MAX_PREVIOUS_CROPS = 3
MAX_DIAGNOSES = 3
MAX_DONE_TASKS = 5
MAX_OPEN_TASKS = 3
MAX_PRODUCTS = 3
MAX_TEXT_CHARS = 240
MAX_ANSWER_CHARS = 1200

# Soil moisture thresholds, in %. "Dry" is the threshold of the app's sensor card.
SOIL_VERY_DRY = 20.0
SOIL_DRY = 35.0
SOIL_WET = 70.0
# Rain in the next 2 days that is enough to wait instead of watering, in mm.
RAIN_ENOUGH_MM = 5.0
FORECAST_DAYS = 3

# Words of a question, in ca / es / en / it, and the words that find the matching
# products in the market (the products have no category yet).
_FERTILIZER = re.compile(
    r"(concim|fertili|abon|adob|compost|humus|letame|estiercol|fems|manure|nutrient|"
    r"cresc|crecer|crece|crezc|creix|grow)",
    re.IGNORECASE,
)
_PESTS = re.compile(
    r"(parassit|plaga|plague|pest|insect|fung|malatt|enferm|malalt|disease|afid|pulgon|"
    r"pugo|oidio|mildiu|muffa|moho|lumac|caracol|cargol|slug|snail)",
    re.IGNORECASE,
)
PRODUCT_TERMS = {
    "fertilizer": (
        "adob",
        "abono",
        "fertili",
        "concim",
        "compost",
        "humus",
        "fems",
        "estiércol",
        "letame",
        "manure",
    ),
    "pests": (
        "insectic",
        "fungic",
        "pesticid",
        "plaga",
        "neem",
        "potàssic",
        "potásico",
        "trampa",
        "antiplag",
        "repel",
    ),
}


def topic_of(question: str) -> str:
    """ "fertilizer", "pests" or "general", from the words of the question."""
    text = normalize(question)
    if _FERTILIZER.search(text):
        return "fertilizer"
    if _PESTS.search(text):
        return "pests"
    return "general"


def _short(text: str | None) -> str | None:
    if not text:
        return None
    text = " ".join(text.split())
    return text if len(text) <= MAX_TEXT_CHARS else text[: MAX_TEXT_CHARS - 1] + "…"


def _number(value: Decimal | float | None, digits: int = 1) -> float | None:
    return None if value is None else round(float(value), digits)


def soil_state(moisture: float | None) -> str | None:
    """ "very_dry", "dry", "ok" or "wet", from the soil moisture in %."""
    if moisture is None:
        return None
    if moisture < SOIL_VERY_DRY:
        return "very_dry"
    if moisture < SOIL_DRY:
        return "dry"
    if moisture > SOIL_WET:
        return "wet"
    return "ok"


def watering_advice(state: str | None, rain_next_2_days_mm: float | None) -> str:
    """What the soil needs, decided by the backend and explained by the model."""
    if state is None:
        return "unknown"
    if state in ("very_dry", "dry"):
        if rain_next_2_days_mm is not None and rain_next_2_days_mm >= RAIN_ENOUGH_MM:
            return "rain_expected"
        return "water_now"
    if state == "wet":
        return "do_not_water"
    return "no_water_needed"


def assess(summary: dict) -> dict:
    """The facts the answer must start from."""
    reading = summary.get("latest_sensor_reading") or {}
    moisture = reading.get("soil_moisture_percent")
    weather = summary.get("weather_next_days")
    rain = round(sum(day["rain_mm"] or 0 for day in weather[:2]), 1) if weather else None
    state = soil_state(moisture)
    return {
        "soil_moisture_percent": moisture,
        "soil_state": state,
        "rain_next_2_days_mm": rain,
        "watering": watering_advice(state, rain),
    }


def _product_dict(product: ConteMercat) -> dict:
    return {
        "id": str(product.id),
        "name": product.product,
        "description": _short(product.description),
        "price_eur": _number(product.price, 2),
    }


def _advice_product(product: ConteMercat) -> AdviceProduct:
    return AdviceProduct(
        id=product.id,
        name=product.product,
        price=float(product.price),
        image_url=(product.image_urls or [None])[0],
    )


@dataclass
class AdviceResult:
    explanation: str
    source: str
    advice: GardenAdvice = field(default_factory=GardenAdvice)


class GardenAdviceService:
    def __init__(self, db: AsyncSession, ask, today=date.today, forecast=None):
        self._db = db
        self._ask = ask
        self._today = today
        # WaterForecastService, for the rain of the next days (optional).
        self._forecast = forecast

    # 1. Garden data ------------------------------------------------------------------

    async def garden_summary(self, field_id: int, today: date | None = None) -> dict:
        """Short summary of the garden: what Gemini reads, and the template too."""
        today = today or self._today()
        # Only the columns needed: the garden row also holds its photo.
        garden = (
            await self._db.execute(
                select(Field.name, Field.soil_type, Field.lat, Field.lon).where(
                    Field.id == field_id
                )
            )
        ).first()
        summary: dict[str, Any] = {
            "garden": garden.name if garden else None,
            "soil_type": garden.soil_type if garden else None,
            "today": today.isoformat(),
            "zones": await self._zones(field_id, today),
            "latest_sensor_reading": await self._latest_reading(field_id),
            "photo_diagnoses": await self._diagnoses(field_id),
        }
        summary.update(await self._tasks(field_id))
        summary["weather_next_days"] = await self._weather(garden)
        summary["assessment"] = assess(summary)
        return summary

    async def _weather(self, garden) -> list[dict] | None:
        if self._forecast is None or garden is None or garden.lat is None or garden.lon is None:
            return None
        try:
            days = await self._forecast.get_days(garden.lat, garden.lon, FORECAST_DAYS)
        except Exception:
            logger.warning("No forecast for the garden advice; answering without it")
            return None
        return [
            {
                "date": day.day.isoformat(),
                "rain_mm": _number(day.rain_mm),
                "rain_probability_percent": day.rain_probability_percent,
                "temp_max_c": _number(day.temperature_max_c),
                "temp_min_c": _number(day.temperature_min_c),
            }
            for day in days
        ]

    async def _zones(self, field_id: int, today: date) -> list[dict]:
        result = await self._db.execute(
            select(Zone, FieldCrop, Crop)
            .outerjoin(FieldCrop, FieldCrop.zone_id == Zone.id)
            .outerjoin(Crop, Crop.id == FieldCrop.crop_id)
            .where(Zone.field_id == field_id)
            .order_by(Zone.id)
        )
        zones = []
        for zone, assignment, crop in result.all():
            # The virtual zone is the whole garden: kept only when it has a crop.
            if zone.is_virtual and crop is None:
                continue
            item: dict[str, Any] = {"zone": zone.name, "crop": crop.name if crop else None}
            if assignment is not None:
                if assignment.planted_at:
                    item["days_since_planting"] = (today - assignment.planted_at).days
                if assignment.expected_harvest_at:
                    item["expected_harvest"] = assignment.expected_harvest_at.isoformat()
                previous = [
                    entry.get("crop_name")
                    for entry in assignment.historical_crops or []
                    if entry.get("crop_name")
                ]
                if previous:
                    item["previous_crops"] = previous[:MAX_PREVIOUS_CROPS]
            zones.append(item)
        return zones[:MAX_ZONES]

    async def _latest_reading(self, field_id: int) -> dict | None:
        result = await self._db.execute(
            select(Telemetry, Device.is_simulated)
            .join(Device, Device.id == Telemetry.device_id)
            .where(Device.field_id == field_id)
            # Real data wins: the simulated device only counts without a real one.
            .order_by(Device.is_simulated.asc(), Telemetry.timestamp.desc())
            .limit(1)
        )
        row = result.first()
        if row is None:
            return None
        reading, simulated = row
        return {
            "date": reading.timestamp.date().isoformat(),
            "soil_moisture_percent": _number(reading.soil_moisture_percent),
            "air_temperature_c": _number(reading.air_temperature_c),
            "air_humidity_percent": _number(reading.air_humidity_percent),
            "light_lux": _number(reading.light_intensity_lux, 0),
            "simulated": bool(simulated),
        }

    async def _diagnoses(self, field_id: int) -> list[dict]:
        result = await self._db.execute(
            select(PlantDiagnosisRecord)
            .where(PlantDiagnosisRecord.field_id == field_id)
            .order_by(PlantDiagnosisRecord.created_at.desc())
            .limit(MAX_DIAGNOSES)
        )
        return [
            {
                "date": record.created_at.date().isoformat(),
                "plant_or_problem": record.name,
                "healthy": record.healthy,
                "saved_advice": _short(record.advice),
                "harvest": record.harvest,
            }
            for record in result.scalars()
        ]

    async def _tasks(self, field_id: int) -> dict:
        done = await self._db.execute(
            select(GardenTask)
            .where(GardenTask.field_id == field_id, GardenTask.completed_at.is_not(None))
            .order_by(GardenTask.completed_at.desc())
            .limit(MAX_DONE_TASKS)
        )
        open_tasks = await self._db.execute(
            select(GardenTask)
            .where(GardenTask.field_id == field_id, GardenTask.completed_at.is_(None))
            .order_by(GardenTask.due_on.is_(None), GardenTask.due_on)
            .limit(MAX_OPEN_TASKS)
        )
        return {
            "work_done": [
                {"date": task.completed_at.date().isoformat(), "task": task.title}
                for task in done.scalars()
            ],
            "open_tasks": [
                {"due": task.due_on.isoformat() if task.due_on else None, "task": task.title}
                for task in open_tasks.scalars()
            ],
        }

    # 2. Market products ----------------------------------------------------------------

    async def market_products(self, topic: str) -> list[ConteMercat]:
        """Up to 3 products on sale whose name or description matches the topic."""
        terms = PRODUCT_TERMS.get(topic)
        if not terms:
            return []
        columns = (ConteMercat.product, ConteMercat.tecnical_name, ConteMercat.description)
        matches = [column.ilike(f"%{term}%") for term in terms for column in columns]
        result = await self._db.execute(
            select(ConteMercat)
            .where(ConteMercat.is_hidden.is_(False), ConteMercat.left_units > 0, or_(*matches))
            .order_by(ConteMercat.created_at.desc())
            .limit(MAX_PRODUCTS)
        )
        return list(result.scalars())

    # 3. Answer -------------------------------------------------------------------------

    async def answer(
        self,
        question: str,
        language: str,
        field_id: int,
        topic: str | None = None,
        watering_answered: bool = False,
    ) -> AdviceResult:
        """
        Answer from the garden data. With watering_answered the water part of the
        question was already answered by the simulation, so only the rest is answered.
        """
        topic = topic if topic in ("fertilizer", "pests") else topic_of(question)
        summary = await self.garden_summary(field_id)
        products = await self.market_products(topic)
        try:
            raw = await self._ask(
                build_advice_prompt(
                    question,
                    summary,
                    [_product_dict(item) for item in products],
                    language,
                    watering_answered,
                )
            )
            text, product_id = parse_advice(raw)
        except Exception:
            logger.warning("Gemini could not answer the garden advice; using the template")
            return AdviceResult(
                explanation=template_advice(summary, products, language, watering_answered),
                source="template",
                advice=GardenAdvice(
                    topic=topic, products=[_advice_product(item) for item in products]
                ),
            )
        chosen = [item for item in products if str(item.id) == product_id]
        if not chosen and topic == "fertilizer":
            # A fertilizer question always gets a product of our market when there is one.
            chosen = products[:1]
        return AdviceResult(
            explanation=text,
            source="gemini",
            advice=GardenAdvice(
                topic=topic,
                products=[_advice_product(item) for item in chosen],
                suggested_product_id=chosen[0].id if chosen else None,
            ),
        )


def parse_advice(raw: str) -> tuple[str, str | None]:
    """Answer text and suggested product id from Gemini's JSON."""
    from services.water_question_service import json_object

    data = json_object(raw)
    text = data.get("answer")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("No answer")
    text = text.strip()
    if len(text) > MAX_ANSWER_CHARS:
        raise ValueError("Answer too long")
    product_id = data.get("product_id")
    return text, product_id if isinstance(product_id, str) else None


# Template answer, when Gemini is not available ----------------------------------------

ADVICE_TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "garden": "Your garden {name}: {zones}.",
        "water_now": "The soil is dry ({soil}%): water today, early in the morning or in the evening.",
        "rain_expected": "The soil is dry ({soil}%), but {rain} mm of rain are expected in the next 2 days: check it again after the rain.",
        "no_water_needed": "The soil moisture is good ({soil}%): there is no need to water now.",
        "do_not_water": "The soil is wet ({soil}%): do not water now.",
        "zone": "{zone}: {crop}",
        "zone_days": "{zone}: {crop} ({days} days since planting)",
        "no_crop": "no crop",
        "no_zones": "no zones with crops yet",
        "reading": "Latest sensor reading ({date}): soil moisture {soil}%, air {air} °C.",
        "simulated": "The reading comes from the simulator.",
        "diagnosis": "Last photo diagnosis ({date}): {name}, {state}.",
        "healthy": "healthy",
        "unhealthy": "needs care",
        "unknown": "not sure",
        "saved_advice": "Saved advice: {advice}",
        "products": "In our market: {names}.",
        "no_ai": "For a personal advice the AI assistant is needed, and it is not "
        "available right now: try again in a few minutes.",
    },
    "es": {
        "garden": "Tu huerto {name}: {zones}.",
        "water_now": "El suelo está seco ({soil}%): riega hoy, temprano por la mañana o por la tarde.",
        "rain_expected": "El suelo está seco ({soil}%), pero se esperan {rain} mm de lluvia en los próximos 2 días: vuelve a mirarlo después de la lluvia.",
        "no_water_needed": "La humedad del suelo es buena ({soil}%): ahora no hace falta regar.",
        "do_not_water": "El suelo está mojado ({soil}%): ahora no riegues.",
        "zone": "{zone}: {crop}",
        "zone_days": "{zone}: {crop} ({days} días desde la siembra)",
        "no_crop": "sin cultivo",
        "no_zones": "todavía no hay zonas con cultivos",
        "reading": "Última lectura de los sensores ({date}): humedad del suelo {soil}%, "
        "aire {air} °C.",
        "simulated": "La lectura viene del simulador.",
        "diagnosis": "Último diagnóstico por foto ({date}): {name}, {state}.",
        "healthy": "sana",
        "unhealthy": "necesita cuidados",
        "unknown": "no está claro",
        "saved_advice": "Consejo guardado: {advice}",
        "products": "En nuestro mercado: {names}.",
        "no_ai": "Para un consejo personal hace falta el asistente de IA, que ahora no "
        "está disponible: inténtalo de nuevo en unos minutos.",
    },
    "ca": {
        "garden": "El teu hort {name}: {zones}.",
        "water_now": "El sòl és sec ({soil}%): rega avui, a primera hora del matí o al vespre.",
        "rain_expected": "El sòl és sec ({soil}%), però s'esperen {rain} mm de pluja els propers 2 dies: torna-ho a mirar després de la pluja.",
        "no_water_needed": "La humitat del sòl és bona ({soil}%): ara no cal regar.",
        "do_not_water": "El sòl és moll ({soil}%): ara no reguis.",
        "zone": "{zone}: {crop}",
        "zone_days": "{zone}: {crop} ({days} dies des de la sembra)",
        "no_crop": "sense cultiu",
        "no_zones": "encara no hi ha zones amb cultius",
        "reading": "Última lectura dels sensors ({date}): humitat del sòl {soil}%, aire {air} °C.",
        "simulated": "La lectura ve del simulador.",
        "diagnosis": "Últim diagnòstic per foto ({date}): {name}, {state}.",
        "healthy": "sana",
        "unhealthy": "necessita cures",
        "unknown": "no és clar",
        "saved_advice": "Consell desat: {advice}",
        "products": "Al nostre mercat: {names}.",
        "no_ai": "Per a un consell personal cal l'assistent d'IA, que ara no està "
        "disponible: torna-ho a provar d'aquí a uns minuts.",
    },
    "it": {
        "garden": "Il tuo orto {name}: {zones}.",
        "water_now": "Il suolo è secco ({soil}%): annaffia oggi, al mattino presto o alla sera.",
        "rain_expected": "Il suolo è secco ({soil}%), ma nei prossimi 2 giorni sono previsti {rain} mm di pioggia: ricontrollalo dopo la pioggia.",
        "no_water_needed": "L'umidità del suolo è buona ({soil}%): ora non serve annaffiare.",
        "do_not_water": "Il suolo è bagnato ({soil}%): ora non annaffiare.",
        "zone": "{zone}: {crop}",
        "zone_days": "{zone}: {crop} ({days} giorni dalla semina)",
        "no_crop": "nessuna coltura",
        "no_zones": "ancora nessuna zona con colture",
        "reading": "Ultima lettura dei sensori ({date}): umidità del suolo {soil}%, aria {air} °C.",
        "simulated": "La lettura viene dal simulatore.",
        "diagnosis": "Ultima diagnosi da foto ({date}): {name}, {state}.",
        "healthy": "sana",
        "unhealthy": "da curare",
        "unknown": "non è chiaro",
        "saved_advice": "Consiglio salvato: {advice}",
        "products": "Nel nostro market: {names}.",
        "no_ai": "Per un consiglio personale serve l'assistente AI, che ora non è "
        "disponibile: riprova tra qualche minuto.",
    },
}


def _value(value: float | None) -> str:
    if value is None:
        return "?"
    return str(int(value)) if float(value).is_integer() else str(value)


def template_advice(
    summary: dict,
    products: list[ConteMercat],
    language: str,
    watering_answered: bool = False,
) -> str:
    texts = ADVICE_TEXTS.get(language, ADVICE_TEXTS["en"])
    zones = [
        (texts["zone_days"] if "days_since_planting" in zone else texts["zone"]).format(
            zone=zone["zone"],
            crop=zone["crop"] or texts["no_crop"],
            days=zone.get("days_since_planting"),
        )
        for zone in summary["zones"]
    ]
    parts = [
        texts["garden"].format(
            name=summary["garden"] or "", zones="; ".join(zones) or texts["no_zones"]
        )
    ]
    assessment = summary.get("assessment") or {}
    watering = None if watering_answered else assessment.get("watering")
    if watering in ("water_now", "rain_expected", "no_water_needed", "do_not_water"):
        parts.append(
            texts[watering].format(
                soil=_value(assessment["soil_moisture_percent"]),
                rain=_value(assessment.get("rain_next_2_days_mm")),
            )
        )
    reading = summary.get("latest_sensor_reading")
    if reading:
        parts.append(
            texts["reading"].format(
                date=reading["date"],
                soil=_value(reading["soil_moisture_percent"]),
                air=_value(reading["air_temperature_c"]),
            )
        )
        if reading["simulated"]:
            parts.append(texts["simulated"])
    diagnoses = summary.get("photo_diagnoses") or []
    if diagnoses:
        last = diagnoses[0]
        state = {True: "healthy", False: "unhealthy"}.get(last["healthy"], "unknown")
        parts.append(
            texts["diagnosis"].format(
                date=last["date"], name=last["plant_or_problem"], state=texts[state]
            )
        )
        if last["saved_advice"]:
            parts.append(texts["saved_advice"].format(advice=last["saved_advice"]))
    if products:
        parts.append(texts["products"].format(names=", ".join(item.product for item in products)))
    parts.append(texts["no_ai"])
    return " ".join(parts)
