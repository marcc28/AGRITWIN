"""Offline MQTT boundary regressions; no broker or real persistence."""

import json
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from services import mqtt_subscriber as mqtt
from services.device_status_monitor import DeviceStatusMonitor


@pytest.mark.parametrize(
    "raw",
    [
        b"\xff",
        b"x" * 4097,
        b"[]",
        b"null",
        b'{"device_id": [], "sensors": {}}',
        b'{"device_id":"esp32_sim_01","sensors":null}',
        b'{"device_id":"esp32_sim_01","sensors":{"air_temperature_c":NaN}}',
        b'{"device_id":"esp32_sim_01","sensors":{"soil_moisture_percent":101}}',
        b'{"device_id":"esp32_sim_01","sensors":{"air_temperature_c":true}}',
    ],
)
def test_invalid_messages_do_not_reach_database_or_monitor(monkeypatch, raw):
    lookup, save, monitor = MagicMock(), MagicMock(), MagicMock()
    monkeypatch.setattr(mqtt, "get_device_field_id", lookup)
    monkeypatch.setattr(mqtt, "save_telemetry", save)
    mqtt.on_message(None, monitor, SimpleNamespace(payload=raw, topic="agritwin/sensors/field_1"))
    lookup.assert_not_called()
    save.assert_not_called()
    monitor.register_message.assert_not_called()


def test_unavailable_sensor_values_remain_supported(monkeypatch):
    payload = {
        "device_id": "esp32_sim_01",
        "sensors": {"air_temperature_c": None, "soil_moisture_percent": 50},
    }
    save = MagicMock()
    monkeypatch.setattr(mqtt, "get_device_field_id", lambda _: 1)
    monkeypatch.setattr(mqtt, "save_telemetry", save)
    mqtt.on_message(
        None,
        None,
        SimpleNamespace(payload=json.dumps(payload).encode(), topic="agritwin/sensors/field_1"),
    )
    save.assert_called_once_with(payload)


def test_production_rejects_plaintext_or_anonymous_client(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("MQTT_TLS", raising=False)
    monkeypatch.delenv("MQTT_USERNAME", raising=False)
    monkeypatch.delenv("MQTT_PASSWORD", raising=False)
    with pytest.raises(RuntimeError, match="Production MQTT requires"):
        mqtt.configure_transport(MagicMock())
    monkeypatch.setenv("MQTT_TLS", "true")
    with pytest.raises(RuntimeError, match="Production MQTT requires"):
        mqtt.configure_transport(MagicMock())


def test_authenticated_tls_checks_certificates(monkeypatch):
    monkeypatch.setattr(mqtt, "MQTT_BROKER", "mqtt.example.invalid")
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("MQTT_TLS", "true")
    monkeypatch.setenv("MQTT_USERNAME", "fixture-backend")
    monkeypatch.setenv("MQTT_PASSWORD", "fixture-password")
    monkeypatch.delenv("MQTT_CA_CERT", raising=False)
    client = MagicMock()
    mqtt.configure_transport(client)
    client.tls_set.assert_called_once_with(ca_certs=None, cert_reqs=mqtt.ssl.CERT_REQUIRED)
    client.tls_insecure_set.assert_called_once_with(False)
    client.username_pw_set.assert_called_once_with("fixture-backend", "fixture-password")


def test_transport_failure_does_not_start_monitor(monkeypatch):
    monitor = MagicMock()
    monkeypatch.setattr(mqtt, "DeviceStatusMonitor", lambda **_: monitor)
    monkeypatch.setattr(
        mqtt, "create_mqtt_client", MagicMock(side_effect=RuntimeError("invalid broker config"))
    )
    with pytest.raises(RuntimeError):
        mqtt.MqttBackgroundService().start()
    monitor.start.assert_not_called()


def test_removed_devices_are_pruned_from_monitor(monkeypatch):
    from services import device_status_monitor as module

    monkeypatch.setattr(module, "get_devices_status", lambda: {})
    monitor = DeviceStatusMonitor()
    monitor.register_message("removed-board")
    monitor.check_devices()
    assert monitor._last_seen == {}


def test_production_requires_device_bound_topic(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setattr(mqtt, "get_device_field_id", lambda _: 1)
    save = MagicMock()
    monkeypatch.setattr(mqtt, "save_telemetry", save)
    payload = json.dumps({"device_id": "board_1", "sensors": {}}).encode()
    mqtt.on_message(None, None, SimpleNamespace(payload=payload, topic="agritwin/sensors/field_1"))
    save.assert_not_called()
    mqtt.on_message(
        None, None, SimpleNamespace(payload=payload, topic="agritwin/sensors/field_1/board_1")
    )
    save.assert_called_once()


def test_public_broker_rejected_in_production(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("MQTT_TLS", "true")
    monkeypatch.setenv("MQTT_USERNAME", "fixture")
    monkeypatch.setenv("MQTT_PASSWORD", "fixture")
    monkeypatch.setattr(mqtt, "MQTT_BROKER", "broker.hivemq.com")
    with pytest.raises(RuntimeError, match="controlled broker"):
        mqtt.configure_transport(MagicMock())
