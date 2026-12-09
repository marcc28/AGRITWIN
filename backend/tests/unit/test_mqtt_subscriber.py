import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock

import db.database as db_module
from services import mqtt_subscriber

# Add project root and 'iot' directory to sys.path so pytest can import the IoT simulator
PROJECT_ROOT = Path(__file__).resolve().parents[3]
IOT_DIR = PROJECT_ROOT / "iot"
for path_str in (str(PROJECT_ROOT), str(IOT_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

# Set a fallback database URL for CI environments before importing db.database
os.environ.setdefault("local_database_URL", "postgresql+asyncpg://user:pass@localhost:5432/testdb")

import mqtt_sensor_simulator  # type: ignore # noqa: E402

# 1. UNIT TESTS FOR SAVE_TELEMETRY (backend/db/database.py)


def test_get_device_field_id_found(monkeypatch):
    """A registered board returns the garden it belongs to."""
    mock_sb = MagicMock()
    mock_sb.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = [
        {"field_id": 57}
    ]
    monkeypatch.setattr(db_module, "supabase", mock_sb)

    assert db_module.get_device_field_id("esp32_ECC9FFFE9680") == 57


def test_get_device_field_id_missing(monkeypatch):
    """An unknown board is not registered to a garden."""
    mock_sb = MagicMock()
    mock_sb.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = []
    monkeypatch.setattr(db_module, "supabase", mock_sb)

    assert db_module.get_device_field_id("esp32_unknown") is None


def test_get_device_field_id_without_supabase(monkeypatch):
    """Without Supabase the board is treated as not registered."""
    monkeypatch.setattr(db_module, "supabase", None)

    assert db_module.get_device_field_id("esp32_sim_01") is None


def test_save_telemetry_without_supabase(monkeypatch):
    """Ensure save_telemetry exits safely when the Supabase client is not configured."""
    monkeypatch.setattr(db_module, "supabase", None)
    result = db_module.save_telemetry({"device_id": "esp32_sim_01"})
    assert result is None


def test_save_telemetry_success(monkeypatch):
    """Verify that save_telemetry maps sensor keys and inserts data into 'telemetry'."""
    mock_sb = MagicMock()
    monkeypatch.setattr(db_module, "supabase", mock_sb)

    payload = {
        "device_id": "esp32_sim_01",
        "timestamp": "2026-10-12T10:00:00Z",
        "sensors": {
            "air_temperature_c": 21.5,
            "air_humidity_percent": 62.0,
            "soil_moisture_percent": 44.0,
            "light_intensity_lux": 29500.0,
        },
    }

    db_module.save_telemetry(payload)

    mock_sb.table.assert_called_once_with("telemetry")
    mock_sb.table.return_value.insert.assert_called_once_with(
        {
            "device_id": "esp32_sim_01",
            "timestamp": "2026-10-12T10:00:00Z",
            "air_temperature_c": 21.5,
            "air_humidity_percent": 62.0,
            "soil_moisture_percent": 44.0,
            "light_intensity_lux": 29500.0,
        }
    )
    mock_sb.table.return_value.insert.return_value.execute.assert_called_once()


def test_save_telemetry_exception(monkeypatch):
    """Ensure database exceptions are caught gracefully without crashing the listener."""
    mock_sb = MagicMock()
    mock_sb.table.side_effect = Exception("Simulated database error")
    monkeypatch.setattr(db_module, "supabase", mock_sb)

    db_module.save_telemetry({"device_id": "esp32_sim_01", "sensors": {}})


# 2. UNIT TESTS FOR MQTT SUBSCRIBER (backend/services/mqtt_subscriber.py)


def test_subscriber_on_connect():
    """Verify MQTT subscriber on_connect callback for both success (rc=0) and error (rc!=0)."""
    mock_client = MagicMock()

    # Success case (rc == 0)
    mqtt_subscriber.on_connect(mock_client, None, None, 0)
    mock_client.subscribe.assert_called_once_with(mqtt_subscriber.MQTT_TOPIC)

    # Error case (rc != 0)
    mock_client.reset_mock()
    mqtt_subscriber.on_connect(mock_client, None, None, 1)
    mock_client.subscribe.assert_not_called()


def _registered_on_field_1(monkeypatch):
    """Treat every device id as registered on field 1."""
    monkeypatch.setattr(mqtt_subscriber, "get_device_field_id", lambda _device_id: 1)


def test_subscriber_on_message(monkeypatch):
    """Verify MQTT subscriber on_message callback with valid and invalid JSON payloads."""
    mock_save = MagicMock()
    monkeypatch.setattr(mqtt_subscriber, "save_telemetry", mock_save)
    _registered_on_field_1(monkeypatch)

    # 1. Valid JSON message
    valid_msg = MagicMock()
    valid_msg.topic = "agritwin/sensors/field_1"
    sample_payload = {
        "device_id": "esp32_sim_01",
        "timestamp": "2026-10-12T10:00:00Z",
        "sensors": {"air_temperature_c": 22.0},
    }
    valid_msg.payload = json.dumps(sample_payload).encode("utf-8")

    mqtt_subscriber.on_message(None, None, valid_msg)
    mock_save.assert_called_once_with(sample_payload)

    # 2. Invalid JSON message (triggers JSONDecodeError branch)
    invalid_msg = MagicMock()
    invalid_msg.topic = "agritwin/sensors/field_1"
    invalid_msg.payload = b"{invalid_json"

    mqtt_subscriber.on_message(None, None, invalid_msg)
    assert mock_save.call_count == 1


def test_subscriber_on_message_registers_device(monkeypatch):
    """Verify on_message tells the device status monitor which board sent data."""
    monkeypatch.setattr(mqtt_subscriber, "save_telemetry", MagicMock())
    _registered_on_field_1(monkeypatch)
    mock_monitor = MagicMock()

    msg = MagicMock()
    msg.topic = "agritwin/sensors/field_1"
    msg.payload = json.dumps({"device_id": "esp32_sim_01", "sensors": {}}).encode("utf-8")

    mqtt_subscriber.on_message(None, mock_monitor, msg)
    mock_monitor.register_message.assert_called_once_with("esp32_sim_01")

    # A JSON payload that is not an object is ignored by the monitor
    mock_monitor.reset_mock()
    msg.payload = b"[1, 2, 3]"
    mqtt_subscriber.on_message(None, mock_monitor, msg)
    mock_monitor.register_message.assert_not_called()


def _private_broker(monkeypatch):
    monkeypatch.setenv("MQTT_BROKER", "mqtt.example.com")
    monkeypatch.setenv("MQTT_PORT", "8883")
    monkeypatch.setenv("MQTT_USERNAME", "agritwin-backend")
    monkeypatch.setenv("MQTT_PASSWORD", "backend-secret")


def test_start_mqtt_listener(monkeypatch):
    """Verify MQTT subscriber client initialization, device monitor start and loop_forever."""
    _private_broker(monkeypatch)
    mock_mqtt_client_cls = MagicMock()
    monkeypatch.setattr(mqtt_subscriber.mqtt, "Client", mock_mqtt_client_cls)
    mock_monitor_cls = MagicMock()
    monkeypatch.setattr(mqtt_subscriber, "DeviceStatusMonitor", mock_monitor_cls)

    mqtt_subscriber.start_mqtt_listener()

    mock_monitor_cls.return_value.start.assert_called_once()
    assert mock_mqtt_client_cls.call_args.kwargs["userdata"] is mock_monitor_cls.return_value

    client_instance = mock_mqtt_client_cls.return_value
    client_instance.tls_set.assert_called_once()
    client_instance.username_pw_set.assert_called_once_with("agritwin-backend", "backend-secret")
    client_instance.connect.assert_called_once_with("mqtt.example.com", 8883, 60)
    client_instance.loop_forever.assert_called_once()


def test_is_mqtt_enabled(monkeypatch):
    """MQTT_ENABLED turns the subscriber on only with a true value (off by default)."""
    monkeypatch.delenv("MQTT_ENABLED", raising=False)
    assert mqtt_subscriber.is_mqtt_enabled() is False

    for value in ("true", "True", "1", "yes", " on "):
        monkeypatch.setenv("MQTT_ENABLED", value)
        assert mqtt_subscriber.is_mqtt_enabled() is True

    for value in ("false", "0", "", "no"):
        monkeypatch.setenv("MQTT_ENABLED", value)
        assert mqtt_subscriber.is_mqtt_enabled() is False


def test_build_client_id_is_unique():
    """Two processes must never share the client id, or the broker disconnects one of them."""
    first = mqtt_subscriber.build_client_id()
    second = mqtt_subscriber.build_client_id()

    assert first.startswith(mqtt_subscriber.MQTT_CLIENT_ID_PREFIX)
    assert first != second


def test_subscriber_on_disconnect():
    """on_disconnect only logs, both for a clean and an unexpected disconnection."""
    mqtt_subscriber.on_disconnect(MagicMock(), None, 0)
    mqtt_subscriber.on_disconnect(MagicMock(), None, 7)


def test_subscriber_ignores_unregistered_device(monkeypatch):
    """A device that is not in a garden is not saved and not marked online."""
    mock_save = MagicMock()
    monkeypatch.setattr(mqtt_subscriber, "save_telemetry", mock_save)
    monkeypatch.setattr(mqtt_subscriber, "get_device_field_id", lambda _device_id: None)
    mock_monitor = MagicMock()

    msg = MagicMock()
    msg.topic = "agritwin/sensors/field_1"
    msg.payload = json.dumps({"device_id": "esp32_unknown", "sensors": {}}).encode("utf-8")

    mqtt_subscriber.on_message(None, mock_monitor, msg)

    mock_save.assert_not_called()
    mock_monitor.register_message.assert_not_called()


def test_subscriber_ignores_wrong_topic(monkeypatch):
    """A registered board can only publish on its own garden topic."""
    mock_save = MagicMock()
    monkeypatch.setattr(mqtt_subscriber, "save_telemetry", mock_save)
    _registered_on_field_1(monkeypatch)

    msg = MagicMock()
    msg.topic = "agritwin/sensors/field_2"
    msg.payload = json.dumps({"device_id": "esp32_sim_01", "sensors": {}}).encode("utf-8")

    mqtt_subscriber.on_message(None, MagicMock(), msg)

    mock_save.assert_not_called()


def test_subscriber_on_message_survives_database_error(monkeypatch):
    """An error while saving must not escape the callback and kill the MQTT thread."""
    monkeypatch.setattr(
        mqtt_subscriber, "save_telemetry", MagicMock(side_effect=RuntimeError("db down"))
    )
    _registered_on_field_1(monkeypatch)
    msg = MagicMock()
    msg.topic = "agritwin/sensors/field_1"
    msg.payload = json.dumps({"device_id": "esp32_sim_01", "sensors": {}}).encode("utf-8")

    mqtt_subscriber.on_message(None, MagicMock(), msg)


def _mock_client_and_monitor(monkeypatch):
    mock_mqtt_client_cls = MagicMock()
    monkeypatch.setattr(mqtt_subscriber.mqtt, "Client", mock_mqtt_client_cls)
    mock_monitor_cls = MagicMock()
    monkeypatch.setattr(mqtt_subscriber, "DeviceStatusMonitor", mock_monitor_cls)
    return mock_mqtt_client_cls, mock_monitor_cls


def test_background_service_does_not_start_without_a_broker(monkeypatch):
    """Missing broker settings must not open a connection, and never the public broker."""
    monkeypatch.delenv("MQTT_BROKER", raising=False)
    monkeypatch.delenv("MQTT_USERNAME", raising=False)
    monkeypatch.delenv("MQTT_PASSWORD", raising=False)
    mock_mqtt_client_cls, _mock_monitor_cls = _mock_client_and_monitor(monkeypatch)

    service = mqtt_subscriber.MqttBackgroundService()
    service.start()

    mock_mqtt_client_cls.assert_not_called()
    assert service.is_running is False


def test_background_service_start_and_stop(monkeypatch):
    """The background service connects without blocking and stops both threads."""
    _private_broker(monkeypatch)
    mock_mqtt_client_cls, mock_monitor_cls = _mock_client_and_monitor(monkeypatch)
    client_instance = mock_mqtt_client_cls.return_value
    monitor_instance = mock_monitor_cls.return_value

    service = mqtt_subscriber.MqttBackgroundService()
    assert service.is_running is False
    assert service.is_connected is False

    service.start()

    monitor_instance.start.assert_called_once()
    assert mock_mqtt_client_cls.call_args.kwargs["userdata"] is monitor_instance
    client_instance.tls_set.assert_called_once()
    client_instance.username_pw_set.assert_called_once_with("agritwin-backend", "backend-secret")
    client_instance.connect_async.assert_called_once_with("mqtt.example.com", 8883, 60)
    client_instance.loop_start.assert_called_once()
    client_instance.connect.assert_not_called()
    client_instance.loop_forever.assert_not_called()
    assert service.is_running is True

    client_instance.is_connected.return_value = True
    assert service.is_connected is True

    # A second start() does not open a second connection
    service.start()
    assert mock_mqtt_client_cls.call_count == 1

    service.stop()

    client_instance.disconnect.assert_called_once()
    client_instance.loop_stop.assert_called_once()
    monitor_instance.stop.assert_called_once()
    assert service.is_running is False


def test_background_service_stop_without_start():
    """stop() is safe when the service was never started."""
    mqtt_subscriber.MqttBackgroundService().stop()


def test_background_service_stop_survives_client_error(monkeypatch):
    """An error while disconnecting still stops the device monitor."""
    _private_broker(monkeypatch)
    mock_mqtt_client_cls, mock_monitor_cls = _mock_client_and_monitor(monkeypatch)
    mock_mqtt_client_cls.return_value.disconnect.side_effect = RuntimeError("socket closed")

    service = mqtt_subscriber.MqttBackgroundService()
    service.start()
    service.stop()

    mock_monitor_cls.return_value.stop.assert_called_once()
    assert service.is_running is False


# 3. UNIT TESTS FOR IOT SENSOR SIMULATOR (iot/mqtt_sensor_simulator.py)


def test_simulator_on_connect():
    """Verify simulator on_connect callback for both success (rc=0) and failure (rc!=0)."""
    if hasattr(mqtt_sensor_simulator, "on_connect"):
        mqtt_sensor_simulator.on_connect(MagicMock(), None, None, 0)
        mqtt_sensor_simulator.on_connect(MagicMock(), None, None, 1)


def test_simulator_run_simulation_and_data_generation(monkeypatch):
    """
    Test the full IoT sensor simulation cycle (update_sensor_data and MQTT publishing)
    by running one iteration of run_simulation and stopping cleanly via KeyboardInterrupt.
    """
    mock_mqtt_client_cls = MagicMock()
    monkeypatch.setattr(mqtt_sensor_simulator.mqtt, "Client", mock_mqtt_client_cls)

    # Simulate valid MQTT publish result
    mock_client_instance = mock_mqtt_client_cls.return_value
    mock_publish_info = MagicMock()
    mock_publish_info.rc = 0
    mock_client_instance.publish.return_value = mock_publish_info

    # Stop the infinite while loop after the first full cycle over all simulated ESP32 devices
    def stop_after_one_cycle(_):
        raise KeyboardInterrupt()

    monkeypatch.setattr(mqtt_sensor_simulator.time, "sleep", stop_after_one_cycle)

    mqtt_sensor_simulator.run_simulation()

    mock_client_instance.connect.assert_called_once()
    assert mock_client_instance.publish.call_count >= 1

    # Verify that the published payload is valid JSON containing sensor readings
    published_args = mock_client_instance.publish.call_args[0]
    published_payload = json.loads(published_args[1])
    assert "device_id" in published_payload
    assert "sensors" in published_payload
