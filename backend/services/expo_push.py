"""Send phone notifications with the Expo push service."""

import logging
import os

import httpx

from services.gemini_tasks import normalize_language

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
# Expo accepts up to 100 notifications in one request.
EXPO_BATCH_SIZE = 100
TIMEOUT_SECONDS = 15
# Expo answers with this error when the app was removed from the phone.
DEVICE_NOT_REGISTERED = "DeviceNotRegistered"

PUSH_TOKEN_PATTERN = r"^Expo(nent)?PushToken\[[^\]]+\]$"

TEXTS: dict[str, dict[str, dict[str, str]]] = {
    "board_stopped": {
        "title": {
            "en": "A board stopped sending",
            "es": "Una placa ha dejado de enviar",
            "ca": "Una placa ha deixat d'enviar",
            "it": "Una scheda ha smesso di inviare",
        },
        "body": {
            "en": "{garden}: the board stopped sending data. The battery may be empty "
            "or the connection may be down.",
            "es": "{garden}: la placa ha dejado de enviar datos. Puede que la batería "
            "esté vacía o que la conexión haya caído.",
            "ca": "{garden}: la placa ha deixat d'enviar dades. Pot ser que la bateria "
            "estigui buida o que la connexió hagi caigut.",
            "it": "{garden}: la scheda ha smesso di inviare dati. La batteria potrebbe "
            "essere scarica o la connessione potrebbe essere interrotta.",
        },
    },
    "weather_alert": {
        "title": {
            "en": "Weather alert in {garden}",
            "es": "Alerta del tiempo en {garden}",
            "ca": "Alerta meteorològica a {garden}",
            "it": "Allerta meteo in {garden}",
        },
    },
    "tasks_today": {
        "title": {
            "en": "Tasks for today",
            "es": "Tareas de hoy",
            "ca": "Tasques d'avui",
            "it": "Attività di oggi",
        },
        "body": {
            "en": "Tasks to do today: {count}",
            "es": "Tareas pendientes para hoy: {count}",
            "ca": "Tasques pendents per avui: {count}",
            "it": "Attività da fare oggi: {count}",
        },
    },
}


def text(kind: str, part: str, language: str | None, **values) -> str:
    """Text of a notification in the language of the user."""
    return TEXTS[kind][part][normalize_language(language)].format(**values)


def message(token: str, kind: str, title: str, body: str, **data) -> dict:
    return {
        "to": token,
        "title": title,
        "body": body,
        "sound": "default",
        "data": {"type": kind, **data},
    }


def _headers() -> dict[str, str]:
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    access_token = os.getenv("EXPO_ACCESS_TOKEN", "").strip()
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    return headers


def send_push(messages: list[dict]) -> list[str]:
    """Send the notifications. Returns the tokens of phones that no longer have the app."""
    invalid: list[str] = []
    if not messages:
        return invalid

    with httpx.Client(timeout=TIMEOUT_SECONDS, headers=_headers()) as client:
        for start in range(0, len(messages), EXPO_BATCH_SIZE):
            batch = messages[start : start + EXPO_BATCH_SIZE]
            try:
                response = client.post(EXPO_PUSH_URL, json=batch)
                response.raise_for_status()
                tickets = response.json().get("data") or []
            except (httpx.HTTPError, ValueError):
                logger.warning("Could not send %s notifications", len(batch), exc_info=True)
                continue
            for sent, ticket in zip(batch, tickets, strict=False):
                details = ticket.get("details") or {}
                if (
                    ticket.get("status") == "error"
                    and details.get("error") == DEVICE_NOT_REGISTERED
                ):
                    invalid.append(sent["to"])
    return invalid
