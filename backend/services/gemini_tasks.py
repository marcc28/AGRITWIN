"""Turn a garden snapshot into tasks and recommendations with Gemini."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from dataclasses import dataclass, field, replace
from datetime import date, timedelta

from google import genai

STALE_HOURS = 12
LANGUAGE_NAMES = {
    "ca": "Catalan",
    "es": "Spanish",
    "en": "English",
    "it": "Italian",
}
PRIORITIES = ("high", "medium", "low")
FUTURE_DAYS = 7
# A pending AI task from the last days moves to today when it repeats.
RECENT_DAYS = 3
# A pending AI task older than this is deleted.
EXPIRE_DAYS = 7
MAX_TASKS = 5
MAX_RECOMMENDATIONS = 3
GEMINI_TIMEOUT_SECONDS = 45
# The plan is written in English and then translated into these languages.
TRANSLATION_LANGUAGES = ("ca", "es", "it")
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class StoredTask:
    id: int
    signature: str | None
    due_on: date | None
    completed: bool
    source: str


@dataclass(frozen=True)
class PlannedTask:
    key: str
    title: str
    details: str | None
    due_on: date
    priority: str
    # Texts in ca, es and it. English stays in title and details.
    translations: dict = field(default_factory=dict)


@dataclass(frozen=True)
class PlannedClose:
    key: str
    due_on: date
    reason: str
    translations: dict = field(default_factory=dict)


@dataclass(frozen=True)
class PlannedRecommendation:
    key: str
    title: str
    details: str | None
    due_on: date
    translations: dict = field(default_factory=dict)


@dataclass(frozen=True)
class AiPlan:
    tasks: list[PlannedTask]
    closes: list[PlannedClose]
    recommendations: list[PlannedRecommendation]


@dataclass(frozen=True)
class TaskChange:
    delete_ids: list[int]
    complete: list[tuple[int, str]]
    insert: list[PlannedTask]
    update: list[tuple[int, PlannedTask]]


def normalize_language(value) -> str:
    """Return one of the app languages ('ca', 'es', 'en', 'it'), 'ca' by default."""
    code = str(value or "").strip().lower()[:2]
    return code if code in LANGUAGE_NAMES else "ca"


def _priority(value) -> str:
    text = str(value or "").strip().lower()
    if text in PRIORITIES:
        return text
    return "medium"


def _date(value, today: date) -> date | None:
    if not isinstance(value, str):
        return None
    try:
        found = date.fromisoformat(value[:10])
    except ValueError:
        return None
    if found < today or found > today + timedelta(days=FUTURE_DAYS):
        return None
    return found


def _text(value, limit: int) -> str:
    return str(value or "").strip()[:limit]


def _key(value) -> str:
    """A short stable id: lowercase letters, digits and underscores."""
    text = re.sub(r"[^a-z0-9]+", "_", str(value or "").strip().lower())
    return text.strip("_")[:80]


def _rows(value) -> list[dict]:
    if not isinstance(value, list):
        return []
    return [row for row in value if isinstance(row, dict)]


def _json_object(raw: str) -> dict:
    """Read the JSON object from the model, even if it adds a sentence around it."""
    text = raw.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fenced:
        text = fenced.group(1).strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            raise
        data = json.loads(text[start : end + 1])
    if not isinstance(data, dict):
        return {}
    return data


def parse_plan(raw: str, today: date, allow_tasks: bool = True) -> AiPlan:
    """Read the model answer and keep only complete, valid rows.

    Without sensors (allow_tasks=False) only recommendations are kept.
    """
    data = _json_object(raw)

    tasks: list[PlannedTask] = []
    closes: list[PlannedClose] = []
    if allow_tasks:
        for row in _rows(data.get("tasks")):
            key = _key(row.get("key"))
            title = _text(row.get("title"), 200)
            due_on = _date(row.get("date"), today)
            if not key or not title or due_on is None:
                continue
            details = _text(row.get("details"), 500) or None
            tasks.append(PlannedTask(key, title, details, due_on, _priority(row.get("priority"))))

        for row in _rows(data.get("close")):
            key = _key(row.get("key"))
            reason = _text(row.get("reason"), 200)
            due_on = _date(row.get("date"), today)
            if not key or not reason or due_on != today:
                continue
            closes.append(PlannedClose(key, due_on, reason))

    recommendations: list[PlannedRecommendation] = []
    for row in _rows(data.get("recommendations")):
        key = _key(row.get("key"))
        title = _text(row.get("title"), 200)
        due_on = _date(row.get("date"), today)
        if not key or not title or due_on is None:
            continue
        details = _text(row.get("details"), 500) or None
        recommendations.append(PlannedRecommendation(key, title, details, due_on))

    return AiPlan(
        tasks[:MAX_TASKS],
        closes[:MAX_TASKS],
        recommendations[:MAX_RECOMMENDATIONS],
    )


def _pending(existing: list[StoredTask], key: str, due_on: date) -> list[StoredTask]:
    return [
        item
        for item in existing
        if item.source == "ai"
        and not item.completed
        and item.signature == key
        and item.due_on == due_on
    ]


def _recent_ids(existing: list[StoredTask], key: str, today: date) -> list[int]:
    start = today - timedelta(days=RECENT_DAYS)
    end = today - timedelta(days=1)
    return [
        item.id
        for item in existing
        if item.source == "ai"
        and not item.completed
        and item.signature == key
        and item.due_on is not None
        and start <= item.due_on <= end
    ]


def _expired_ids(existing: list[StoredTask], today: date) -> list[int]:
    limit = today - timedelta(days=EXPIRE_DAYS)
    return [
        item.id
        for item in existing
        if item.source == "ai"
        and not item.completed
        and item.due_on is not None
        and item.due_on < limit
    ]


def apply_plan(today: date, existing: list[StoredTask], plan: AiPlan) -> TaskChange:
    """Decide what to store.

    A repeated recent task collapses onto today, one day never holds the same
    task twice, and a pending AI task older than a week is deleted.
    """
    wanted_today = {item.key for item in plan.tasks if item.due_on == today}
    delete_ids: list[int] = _expired_ids(existing, today)
    complete: list[tuple[int, str]] = []
    insert: list[PlannedTask] = []
    update: list[tuple[int, PlannedTask]] = []
    seen_days: set[tuple[str, date]] = set()

    for item in plan.tasks:
        marker = (item.key, item.due_on)
        if marker in seen_days:
            continue
        seen_days.add(marker)
        pending = _pending(existing, item.key, item.due_on)
        if pending:
            update.append((pending[0].id, item))
            delete_ids.extend(row.id for row in pending[1:])
        elif not any(row.signature == item.key and row.due_on == item.due_on for row in existing):
            # Not there yet. A done task, or one the user took over, counts.
            insert.append(item)
        if item.due_on == today:
            delete_ids.extend(_recent_ids(existing, item.key, today))

    for item in plan.closes:
        if item.key in wanted_today:
            continue
        pending = _pending(existing, item.key, today)
        complete.extend((row.id, item.reason) for row in pending)
        delete_ids.extend(_recent_ids(existing, item.key, today))

    completed_ids = {row_id for row_id, _reason in complete}
    unique_deletes = [row_id for row_id in dict.fromkeys(delete_ids) if row_id not in completed_ids]
    return TaskChange(unique_deletes, complete, insert, update)


def build_prompt(snapshot: dict) -> str:
    """Ask for the plan in English. The user's language is applied afterwards."""
    return (
        "You help a gardener decide what to do in one garden. "
        "'today' is the garden's local date. "
        "Use the sensor readings, the weather forecast, the weather alerts and "
        "the crops together.\n"
        "Rules:\n"
        "- Watering: if the soil is dry and rain is coming, do not create a "
        "watering task; add a recommendation that says not to water yet. If the "
        "soil is dry and no rain is coming, create a watering task.\n"
        "- Harvest: each crop has planted_at and days_since_planted. Use ordinary "
        "knowledge of how long that crop takes to be ready (for example about "
        "three weeks for radish, longer for tomato). If expected_harvest_at is "
        "given, trust it over your own estimate. When a crop is ready or about "
        "to be, create a harvest task. Never invent a crop or a harvest that is "
        "not in crops.\n"
        "- Weather alerts such as frost, heat or wind: add a task or a "
        "recommendation to protect the plants when it matters for these crops.\n"
        "- Sensors: 'sensors' tells how many boards exist, how many are online "
        "and when the last reading arrived. If the readings are old or missing, "
        "do not decide from them and say that the data is old.\n"
        "- If a task for today is no longer needed, put it in close with the "
        "reason, for example that it already rained.\n"
        "- planned_tasks lists the tasks of the last and next 7 days. Do not "
        "repeat a task that already exists on that day.\n"
        "- If can_create_tasks is false, return empty tasks and empty close: "
        "only recommendations are allowed.\n"
        f"- At most {MAX_TASKS} tasks and {MAX_RECOMMENDATIONS} recommendations. "
        "If nothing is needed, return empty lists.\n"
        "- Write title, details and reason in English. Keep them short "
        "and practical. Use each crop name exactly as it is written in crops.\n"
        "- key is a short stable english id in lowercase snake_case: the action, "
        "plus the crop when it is about one crop (water, skip_water, fertilize, "
        "harvest_tomato, protect_frost). The same need must always use the same "
        "key.\n"
        "- priority is high for urgent, medium for normal, low for optional.\n"
        "- date is today or a later day inside the forecast, as YYYY-MM-DD.\n\n"
        "Reply with JSON only, in this shape: "
        '{"recommendations":[{"key":"skip_water","date":"YYYY-MM-DD","title":"...","details":"..."}],'
        '"tasks":[{"key":"water","date":"YYYY-MM-DD","title":"...","details":"...","priority":"high"}],'
        '"close":[{"key":"water","date":"YYYY-MM-DD","reason":"..."}]}\n\n'
        f"{json.dumps(snapshot, default=str, ensure_ascii=False)}"
    )


def _gemini_settings() -> tuple[str, str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("MODEL_USE_IN_RECOMENDATION", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    if not model:
        raise RuntimeError("MODEL_USE_IN_RECOMENDATION is not configured")
    return api_key, model


async def ask_gemini(snapshot: dict, _language: str = "en") -> str:
    """Ask for the plan in English. The language argument is not sent to the model."""
    api_key, model = _gemini_settings()
    client = genai.Client(api_key=api_key)
    response = await asyncio.wait_for(
        client.aio.interactions.create(
            model=model,
            input=build_prompt(snapshot),
            generation_config={"temperature": 0.2, "max_output_tokens": 4000},
        ),
        timeout=GEMINI_TIMEOUT_SECONDS,
    )
    text = response.output_text
    if not text:
        raise RuntimeError("Gemini returned an empty response")
    return text


def _item_id(kind: str, key: str, due_on: date) -> str:
    return f"{kind}:{key}:{due_on.isoformat()}"


def _translation_payload(plan: AiPlan) -> list[dict]:
    rows = []
    for item in plan.tasks:
        rows.append(
            {
                "id": _item_id("task", item.key, item.due_on),
                "title": item.title,
                "details": item.details or "",
            }
        )
    for item in plan.recommendations:
        rows.append(
            {
                "id": _item_id("notice", item.key, item.due_on),
                "title": item.title,
                "details": item.details or "",
            }
        )
    for item in plan.closes:
        rows.append(
            {
                "id": _item_id("close", item.key, item.due_on),
                "reason": item.reason,
            }
        )
    return rows


def _translated_block(row: dict, fields: tuple[str, ...]) -> dict:
    block = {}
    for name in fields:
        text = str(row.get(name) or "").strip()
        if text:
            block[name] = text[:500]
    return block


def apply_translations(plan: AiPlan, by_language: dict[str, dict]) -> AiPlan:
    """Attach the translated texts. A missing language keeps the English source."""

    def translations_for(kind: str, key: str, due_on: date, fields: tuple[str, ...]) -> dict:
        item_id = _item_id(kind, key, due_on)
        found = {}
        for language, rows in by_language.items():
            row = rows.get(item_id)
            if not isinstance(row, dict):
                continue
            block = _translated_block(row, fields)
            if block:
                found[language] = block
        return found

    tasks = [
        replace(
            item,
            translations=translations_for("task", item.key, item.due_on, ("title", "details")),
        )
        for item in plan.tasks
    ]
    recommendations = [
        replace(
            item,
            translations=translations_for("notice", item.key, item.due_on, ("title", "details")),
        )
        for item in plan.recommendations
    ]
    closes = [
        replace(
            item,
            translations=translations_for("close", item.key, item.due_on, ("reason",)),
        )
        for item in plan.closes
    ]
    return AiPlan(tasks, closes, recommendations)


def _with_reader_crop_names(
    payload: list[dict], forms: list[dict[str, str]], language: str
) -> list[dict]:
    """Put the crop name in the target language before the sentence is translated."""
    from services.crop_names import rename_crops

    pinned = []
    for row in payload:
        copy = dict(row)
        for key in ("title", "details", "reason"):
            text = copy.get(key)
            if isinstance(text, str) and text:
                copy[key] = rename_crops(text, forms, language) or text
        pinned.append(copy)
    return pinned


async def translate_plan(plan: AiPlan, forms: list[dict[str, str]] | None = None) -> AiPlan:
    """Translate the English plan into Catalan, Spanish and Italian.

    A language that fails is skipped. The tasks are kept in English.
    Crop names are already in the target language, so the sentence translator
    is told to copy them instead of turning them back into Spanish.
    """
    payload = _translation_payload(plan)
    if not payload:
        return plan
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("MODEL_USE_IN_TRANSLATION", "").strip()
    if not api_key or not model:
        return plan

    from services.translation_service import TranslationService

    service = TranslationService(genai.Client(api_key=api_key), model)
    by_language: dict[str, dict] = {}
    for language in TRANSLATION_LANGUAGES:
        language_payload = _with_reader_crop_names(payload, forms, language) if forms else payload
        try:
            translated = await service.translate(
                language_payload,
                language,
                source_language="en",
                note=(
                    "Crop names are already in the target language. "
                    "Copy each crop name exactly and do not translate it."
                    if forms
                    else None
                ),
            )
        except Exception:
            logger.warning("Could not translate the tasks into %s", language, exc_info=True)
            continue
        if not isinstance(translated, list):
            logger.warning("Translation into %s did not return a list", language)
            continue
        rows = {}
        for row in translated:
            if isinstance(row, dict) and row.get("id"):
                rows[str(row["id"])] = row
        by_language[language] = rows
    return apply_translations(plan, by_language)
