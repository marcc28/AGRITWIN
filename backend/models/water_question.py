"""Request and response of the what-if water question asked to the garden."""

from typing import Literal

from pydantic import BaseModel, Field

from models.water_simulation import WaterSimulationRequest, WaterSimulationResponse

QuestionIntent = Literal[
    "water_need", "no_irrigation", "rain_vs_irrigation", "fixed_irrigation", "unsupported"
]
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
