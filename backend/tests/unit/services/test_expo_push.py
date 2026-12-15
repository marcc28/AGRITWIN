import httpx
import pytest

from services import expo_push
from services.expo_push import EXPO_PUSH_URL, message, send_push, text

REAL_CLIENT = httpx.Client


@pytest.fixture
def expo(monkeypatch):
    """Fake Expo server. Each answer is the JSON body or an exception to raise."""
    requests = []
    answers = []

    def handler(request):
        requests.append(request)
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return httpx.Response(200, json=answer)

    def client(**kwargs):
        return REAL_CLIENT(transport=httpx.MockTransport(handler), **kwargs)

    monkeypatch.setattr(expo_push.httpx, "Client", client)
    return requests, answers


def test_the_texts_use_the_language_of_the_user_and_catalan_by_default():
    assert text("tasks_today", "title", "es") == "Tareas de hoy"
    assert text("tasks_today", "body", "en-GB", count=3) == "Tasks to do today: 3"
    assert text("board_stopped", "title", None) == "Una placa ha deixat d'enviar"
    assert text("weather_alert", "title", "fr", garden="Hort") == "Alerta meteorològica a Hort"


def test_a_message_has_the_token_texts_sound_and_type():
    assert message("ExponentPushToken[a]", "tasks_today", "T", "B", field_id=1) == {
        "to": "ExponentPushToken[a]",
        "title": "T",
        "body": "B",
        "sound": "default",
        "data": {"type": "tasks_today", "field_id": 1},
    }


def test_nothing_is_sent_without_messages(expo):
    requests, _ = expo

    assert send_push([]) == []
    assert requests == []


def test_messages_are_sent_in_batches_and_removed_phones_are_returned(expo, monkeypatch):
    requests, answers = expo
    monkeypatch.setenv("EXPO_ACCESS_TOKEN", "expo-token")
    messages = [message(f"ExponentPushToken[{n}]", "tasks_today", "T", "B") for n in range(101)]
    answers.append(
        {
            "data": [{"status": "ok"}] * 99
            + [
                {"status": "error", "details": {"error": "DeviceNotRegistered"}},
                {"status": "error", "details": {"error": "MessageRateExceeded"}},
            ]
        }
    )
    answers.append({"data": [{"status": "error", "details": {"error": "DeviceNotRegistered"}}]})

    assert send_push(messages) == ["ExponentPushToken[99]", "ExponentPushToken[100]"]
    assert [len(httpx.Response(200, content=r.content).json()) for r in requests] == [100, 1]
    assert str(requests[0].url) == EXPO_PUSH_URL
    assert requests[0].headers["Authorization"] == "Bearer expo-token"


def test_a_failed_batch_does_not_stop_the_others(expo, monkeypatch):
    requests, answers = expo
    monkeypatch.delenv("EXPO_ACCESS_TOKEN", raising=False)
    monkeypatch.setattr(expo_push, "EXPO_BATCH_SIZE", 1)
    messages = [message(f"ExponentPushToken[{n}]", "tasks_today", "T", "B") for n in range(2)]
    answers.extend(
        [
            httpx.ConnectError("Expo is down"),
            {"data": [{"status": "error", "details": {"error": "DeviceNotRegistered"}}]},
        ]
    )

    assert send_push(messages) == ["ExponentPushToken[1]"]
    assert len(requests) == 2
    assert "Authorization" not in requests[1].headers
