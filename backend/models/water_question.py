"""Request and response of the what-if water question asked to the garden."""

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from models.water_simulation import WaterSimulationRequest, WaterSimulationResponse

QuestionIntent = Literal[
    "water_need",
    "no_irrigation",
    "rain_vs_irrigation",
    "fixed_irrigation",
    "garden_advice",
    "unsupported",
]
AdviceTopic = Literal["fertilizer", "pests", "general"]
AnswerLanguage = Literal["ca", "es", "en", "it"]


class WaterQuestionRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    lang: AnswerLanguage = "ca"


class RainComparison(BaseModel):
    """Irrigation needed with the forecast rain and as if it did not rain."""

    irrigation_with_rain_mm: float
    irrigation_without_rain_mm: float
    irrigation_with_rain_liters: float | None
    irrigation_without_rain_liters: float | None
    saved_liters: float | None
    rain_replaces_irrigation: bool


class AdviceProduct(BaseModel):
    """A product of our market that fits the advice."""

    id: UUID
    name: str
    price: float
    image_url: str | None = None


class RainDay(BaseModel):
    date: date
    # The forecast starts today: "today", "tomorrow" or "day_after_tomorrow".
    when: Literal["today", "tomorrow", "day_after_tomorrow"]
    rain_mm: float
    rain_probability_percent: float | None = None


class ZoneNow(BaseModel):
    zone: str
    crop: str
    thirsty_today: bool
    # Only when the garden must be watered today: the water to bring the soil back.
    water_today_mm: float | None = None
    water_today_liters: float | None = None
    # Only for 10000 L or more, easier to read in cubic meters.
    water_today_m3: float | None = None


class SoilNow(BaseModel):
    """The real situation of today, from the soil sensor and the forecast."""

    measured_soil_moisture_percent: float | None = None
    # "water_now": thirsty and the rain does not help soon enough; "rain_expected":
    # thirsty but the rain of the next days is enough; "no_water_needed".
    watering: Literal["water_now", "rain_expected", "no_water_needed"]
    rain_next_days: list[RainDay] = []
    rain_next_2_days_mm: float = 0.0
    zones: list[ZoneNow] = []
    water_today_total_liters: float | None = None
    water_today_total_m3: float | None = None


class GardenAdvice(BaseModel):
    """Extra data of an answer to a garden advice question."""

    topic: AdviceTopic = "general"
    # The product Gemini suggested, or every product found when Gemini is not available.
    products: list[AdviceProduct] = []
    suggested_product_id: UUID | None = None


class WaterQuestionResponse(BaseModel):
    question: str
    language: AnswerLanguage
    intent: QuestionIntent
    # "gemini" when the explanation was written by Gemini and passed the number check,
    # "template" when the backend wrote it from the same numbers.
    explanation_source: Literal["gemini", "template"]
    explanation: str
    scenario: WaterSimulationRequest | None = None
    # The daily series the 3D view plays. None for an unsupported question.
    simulation: WaterSimulationResponse | None = None
    rain_comparison: RainComparison | None = None
    # What the garden needs today, decided by the backend (water questions only).
    soil_now: SoilNow | None = None
    # Only for a garden advice question: answered from the garden data, not simulated.
    advice: GardenAdvice | None = None
