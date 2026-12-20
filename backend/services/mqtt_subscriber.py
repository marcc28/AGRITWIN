"""
MQTT subscriber service.

Receives the telemetry sent by the ESP32 boards (or the simulator), saves it
in Supabase and keeps devices.battery_status up to date.

It can run in two ways:

    * Together with the API (Render): main.py starts MqttBackgroundService in
      the FastAPI lifespan when MQTT_ENABLED=true. paho-mqtt runs the network
      loop in its own thread, so the API keeps answering requests.
    * Alone (local tests): `uv run python -m services.mqtt_subscriber`
      blocks the terminal with loop_forever().
"""

import json
import math
import os
import re
import socket
import ssl
import uuid

import paho.mqtt.client as mqtt

from db.database import get_device_field_id, save_telemetry
from services.device_status_monitor import DeviceStatusMonitor
from services.notification_service import notify_board_stopped

# MQTT CONFIGURATION
# The defaults match the firmware and the simulator; they can be changed from .env

MQTT_BROKER = os.getenv("MQTT_BROKER", "broker.hivemq.com")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
# Using the '#' wildcard to subscribe to ALL fields (e.g., field_1, field_2)
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "agritwin/sensors/#")
MQTT_KEEPALIVE_SECONDS = 60
MQTT_CLIENT_ID_PREFIX = "AgriTwin_FastAPI_Backend"

# Seconds between reconnection attempts when the broker is unreachable
MQTT_RECONNECT_MIN_DELAY = 1
MQTT_RECONNECT_MAX_DELAY = 60

_TRUE_VALUES = {"1", "true", "yes", "on"}


def is_mqtt_enabled() -> bool:
    """True when the subscriber must start together with the API (MQTT_ENABLED=true)."""
    return os.getenv("MQTT_ENABLED", "false").strip().lower() in _TRUE_VALUES


def build_client_id() -> str:
    """
    Returns a unique client id for this process.

    The broker disconnects a client when another one connects with the same id,
    so a fixed id would make Render and a local backend kick each other out.
    """
    return f"{MQTT_CLIENT_ID_PREFIX}_{socket.gethostname()}_{uuid.uuid4().hex[:6]}"


# MQTT CALLBACKS


def on_connect(client, userdata, flags, rc):
    """Callback triggered when connected to the broker."""
    if rc == 0:
        print(f"[BACKEND-SUCCESS] Connected to MQTT broker: {MQTT_BROKER}")
        # Subscribe on every (re)connection: a new session forgets the subscriptions
        client.subscribe(MQTT_TOPIC)
        print(f"[BACKEND-INFO] Subscribed and listening on topic: {MQTT_TOPIC}")
    else:
        print(f"[BACKEND-ERROR] Connection failed. Code: {rc}")


def on_disconnect(client, userdata, rc):
    """Callback triggered when the connection with the broker is closed."""
    if rc == 0:
        print("[BACKEND-INFO] Disconnected from the MQTT broker.")
    else:
        # paho-mqtt reconnects by itself while its network loop is running
        print(
            f"[BACKEND-WARNING] Lost connection with the MQTT broker (code {rc}). Reconnecting..."
        )


def expected_topic(field_id: int) -> str:
    """Topic a board of this garden is allowed to publish on."""
    return f"agritwin/sensors/field_{field_id}"


MAX_TELEMETRY_BYTES = 4096
_SENSOR_RANGES = {
    "air_temperature_c": (-100, 150),
    "air_humidity_percent": (0, 100),
    "soil_moisture_percent": (0, 100),
    "light_intensity_lux": (0, 250000),
}


def validate_telemetry(payload: dict) -> bool:
    device_id = payload.get("device_id")
    if not isinstance(device_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", device_id):
        return False
    sensors = payload.get("sensors")
    if not isinstance(sensors, dict):
        return False
    for name, value in sensors.items():
        if name not in _SENSOR_RANGES:
            return False
        if value is None:
            continue  # Firmware uses null for an unavailable sensor.
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            return False
        low, high = _SENSOR_RANGES[name]
        if not low <= value <= high:
            return False
    timestamp = payload.get("timestamp")
    return timestamp is None or isinstance(timestamp, str) and len(timestamp) <= 64


def configure_transport(client) -> None:
    """Production telemetry must use an authenticated, certificate-verified broker."""
    production = os.getenv("ENVIRONMENT", "development").strip().lower() == "production"
    tls = os.getenv("MQTT_TLS", "false").strip().lower() in _TRUE_VALUES
    username = os.getenv("MQTT_USERNAME", "").strip()
    password = os.getenv("MQTT_PASSWORD", "")
    if production and (not tls or not username or not password):
        raise RuntimeError(
            "Production MQTT requires MQTT_TLS=true, MQTT_USERNAME and MQTT_PASSWORD"
        )
    if production and MQTT_BROKER.lower().rstrip(".") in {
        "broker.hivemq.com",
        "test.mosquitto.org",
        "broker.emqx.io",
    }:
        raise RuntimeError("Production MQTT requires a controlled broker, not a public test broker")
    if bool(username) != bool(password):
        raise RuntimeError("MQTT username and password must be configured together")
    if tls:
        client.tls_set(ca_certs=os.getenv("MQTT_CA_CERT") or None, cert_reqs=ssl.CERT_REQUIRED)
        client.tls_insecure_set(False)
    if username:
        client.username_pw_set(username, password)


def on_message(client, userdata, msg):
    """Callback triggered when a new message is received from the broker."""
    try:
        # Bound work before decoding and before any database lookup.
        if not isinstance(msg.payload, bytes) or len(msg.payload) > MAX_TELEMETRY_BYTES:
            return
        payload = json.loads(msg.payload.decode("utf-8"))
        if not isinstance(payload, dict) or not validate_telemetry(payload):
            print("[BACKEND-ERROR] Received message is not a JSON object.")
            return

        device_id = payload.get("device_id")
        if not isinstance(device_id, str) or not device_id:
            print("[BACKEND-ERROR] Received message has no device_id.")
            return

        # A public broker accepts any publisher. Keep only a board that is
        # registered to a garden and that published on that garden's topic.
        field_id = get_device_field_id(device_id)
        if field_id is None:
            print(f"[BACKEND-WARNING] Ignored message from unregistered device {device_id}.")
            return
        bound_topic = expected_topic(field_id) + "/" + device_id
        production = os.getenv("ENVIRONMENT", "development").strip().lower() == "production"
        allowed_topics = {bound_topic} if production else {bound_topic, expected_topic(field_id)}
        if msg.topic not in allowed_topics:
            print(f"[BACKEND-WARNING] Ignored message from {device_id} on topic {msg.topic}.")
            return

        print(f"\n[BACKEND-RECEIVE] New data intercepted on topic: {msg.topic}")

        # --- DATABASE CONNECTION ---
        # Pass the 'payload' dictionary directly to the database function
        save_telemetry(payload)

        # --- DEVICE STATUS (battery_status) ---
        # 'userdata' is the DeviceStatusMonitor passed to the MQTT client
        if userdata is not None:
            userdata.register_message(device_id)

    except json.JSONDecodeError:
        print("[BACKEND-ERROR] Received message is not a valid JSON.")
    except Exception as e:
        # Never let one bad message stop the network loop thread
        print(f"[BACKEND-ERROR] Error processing MQTT message: {e}")


def create_mqtt_client(device_monitor: DeviceStatusMonitor | None) -> mqtt.Client:
    """Creates the MQTT client with the callbacks; the monitor is passed as 'userdata'."""
    client = mqtt.Client(
        mqtt.CallbackAPIVersion.VERSION1,
        build_client_id(),
        userdata=device_monitor,
    )
    configure_transport(client)
    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message
    client.reconnect_delay_set(
        min_delay=MQTT_RECONNECT_MIN_DELAY, max_delay=MQTT_RECONNECT_MAX_DELAY
    )
    return client


# BACKGROUND SERVICE (started by the FastAPI lifespan in main.py)


class MqttBackgroundService:
    """Runs the MQTT subscriber and the device status monitor without blocking the API."""

    def __init__(self):
        self._client: mqtt.Client | None = None
        self._monitor: DeviceStatusMonitor | None = None

    @property
    def is_running(self) -> bool:
        return self._client is not None

    @property
    def is_connected(self) -> bool:
        return self._client is not None and self._client.is_connected()

    def start(self) -> None:
        """Starts the monitor thread and the MQTT network loop thread."""
        if self._client is not None:
            return

        print("[BACKEND-INFO] Starting MQTT subscriber in background...")

        # Background thread that sets devices.battery_status to True/False
        self._monitor = DeviceStatusMonitor(on_stopped=notify_board_stopped)
        self._client = create_mqtt_client(self._monitor)
        self._monitor.start()
        # connect_async() does not block the API startup: the connection is made
        # by the loop thread, which also retries when the broker is unreachable
        self._client.connect_async(MQTT_BROKER, MQTT_PORT, MQTT_KEEPALIVE_SECONDS)
        self._client.loop_start()

    def stop(self) -> None:
        """Disconnects from the broker and stops both background threads."""
        if self._client is not None:
            try:
                self._client.disconnect()
                self._client.loop_stop()
            except Exception as e:
                print(f"[BACKEND-ERROR] Error stopping the MQTT client: {e}")
            self._client = None

        if self._monitor is not None:
            self._monitor.stop()
            self._monitor = None

        print("[BACKEND-INFO] MQTT subscriber stopped.")


# STANDALONE LISTENER (local tests without the API)


def start_mqtt_listener():
    print("[BACKEND-INFO] Initializing MQTT Subscriber Service...")

    # Background thread that sets devices.battery_status to True/False
    device_monitor = DeviceStatusMonitor(on_stopped=notify_board_stopped)
    client = create_mqtt_client(device_monitor)
    device_monitor.start()

    print("[BACKEND-INFO] Attempting connection...")
    client.connect(MQTT_BROKER, MQTT_PORT, MQTT_KEEPALIVE_SECONDS)

    # loop_forever() blocks the execution and keeps listening indefinitely
    client.loop_forever()


if __name__ == "__main__":
    start_mqtt_listener()
