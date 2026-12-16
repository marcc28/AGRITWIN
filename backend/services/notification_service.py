"""The three phone notifications: a board stops, a weather alert and the tasks of today."""

import asyncio
from collections import defaultdict
from uuid import UUID

from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import delete_push_tokens, get_board_owner
from db.schema import Field, GardenTask, PushToken, UserProfile, WeatherCache
from services.expo_push import message, send_push, text
from services.task_service import madrid_today


def _types(value: str | None) -> list[str]:
    return [item for item in (value or "").split(",") if item]


def notify_board_stopped(device_id: str) -> None:
    """Called by the device monitor when battery_status changes from true to false."""
    owner = get_board_owner(device_id)
    if not owner or not owner["enabled"] or not owner["tokens"]:
        return
    language = owner["language"]
    title = text("board_stopped", "title", language)
    body = text("board_stopped", "body", language, garden=owner["garden"])
    messages = [
        message(token, "board_stopped", title, body, field_id=owner["field_id"])
        for token in owner["tokens"]
    ]
    delete_push_tokens(send_push(messages))


class NotificationService:
    def __init__(self, session: AsyncSession):
        self._db = session

    async def save_token(self, user_id: UUID, token: str) -> None:
        """Keep the token of the phone. A phone belongs to the last user logged in."""
        row = await self._db.scalar(select(PushToken).where(PushToken.token == token))
        if row is None:
            self._db.add(PushToken(user_id=user_id, token=token))
        elif row.user_id != user_id:
            row.user_id = user_id
            row.tasks_notified_on = None
        await self._db.commit()

    async def send_weather_alerts(self) -> int:
        """Send the alerts of each garden that were not sent yet. Returns how many were sent."""
        result = await self._db.execute(
            select(WeatherCache, Field.name, Field.user_id)
            .join(Field, Field.id == WeatherCache.field_id)
            .where(or_(WeatherCache.alert_active, WeatherCache.alert_notified.is_not(None)))
        )
        rows = result.all()
        tokens = await self._tokens({user_id for _, _, user_id in rows}, weather=True)

        messages = []
        for cache, garden, user_id in rows:
            current = _types(cache.alert_type) if cache.alert_active else []
            already_sent = _types(cache.alert_notified)
            cache.alert_notified = ",".join(current) or None
            if not any(alert not in already_sent for alert in current):
                continue
            for token, language in tokens.get(user_id, []):
                title = text("weather_alert", "title", language, garden=garden)
                messages.append(
                    message(
                        token.token,
                        "weather_alert",
                        title,
                        cache.alert_message or title,
                        field_id=cache.field_id,
                    )
                )
        await self._db.commit()
        return await self._send(messages)

    async def send_tasks_today(self) -> int:
        """Send once a day the number of tasks of today. Returns how many were sent."""
        today = madrid_today()
        result = await self._db.execute(
            select(Field.user_id, func.count(GardenTask.id))
            .join(Field, Field.id == GardenTask.field_id)
            .where(
                GardenTask.kind == "task",
                GardenTask.due_on == today,
                GardenTask.completed_at.is_(None),
            )
            .group_by(Field.user_id)
        )
        counts = dict(result.all())
        tokens = await self._tokens(set(counts))

        messages = []
        for user_id, count in counts.items():
            for token, language in tokens.get(user_id, []):
                if token.tasks_notified_on == today:
                    continue
                token.tasks_notified_on = today
                title = text("tasks_today", "title", language)
                body = text("tasks_today", "body", language, count=count)
                messages.append(message(token.token, "tasks_today", title, body))
        await self._db.commit()
        return await self._send(messages)

    async def _tokens(
        self, user_ids: set[UUID], weather: bool = False
    ) -> dict[UUID, list[tuple[PushToken, str | None]]]:
        """Tokens of the users who want notifications, with the language of each user."""
        if not user_ids:
            return {}
        query = (
            select(PushToken, UserProfile.language)
            .join(UserProfile, UserProfile.id == PushToken.user_id, isouter=True)
            .where(
                PushToken.user_id.in_(user_ids),
                UserProfile.notifications_enabled.is_not(False),
            )
        )
        if weather:
            query = query.where(UserProfile.weather_alerts_enabled.is_not(False))
        tokens: dict[UUID, list[tuple[PushToken, str | None]]] = defaultdict(list)
        for token, language in (await self._db.execute(query)).all():
            tokens[token.user_id].append((token, language))
        return tokens

    async def _send(self, messages: list[dict]) -> int:
        invalid = await asyncio.to_thread(send_push, messages)
        if invalid:
            await self._db.execute(delete(PushToken).where(PushToken.token.in_(invalid)))
            await self._db.commit()
        return len(messages)
