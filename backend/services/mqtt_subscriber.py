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
import os
import socket
import uuid

import paho.mqtt.client as mqtt

from db.database import get_device_field_id, save_telemetry
from services.device_status_monitor import DeviceStatusMonitor
from services.mqtt_credentials import expected_topic

# MQTT CONFIGURATION
# Host, port, username and password come from the environment. There is no
# public broker and no anonymous login. TLS is always on (port 8883).

# Using the '#' wildcard to subscribe to ALL fields (e.g., field_1, field_2)
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "agritwin/sensors/#")
MQTT_KEEPALIVE_SECONDS = 60
MQTT_CLIENT_ID_PREFIX = "AgriTwin_FastAPI_Backend"

# Seconds between reconnection attempts when the broker is unreachable
MQTT_RECONNECT_MIN_DELAY = 1
MQTT_RECONNECT_MAX_DELAY = 60

_TRUE_VALUES = {"1", "true", "yes", "on"}


def broker_host() -> str:
    return os.getenv("MQTT_BROKER", "").strip()


def broker_port() -> int:
    return int(os.getenv("MQTT_PORT", "8883"))


def broker_is_configured() -> bool:
    """The subscriber starts only with a private broker and its own password."""
    username = os.getenv("MQTT_USERNAME", "").strip()
    password = os.getenv("MQTT_PASSWORD", "")
    return bool(broker_host() and username and password)


def secure_client(client: mqtt.Client) -> None:
    """TLS, and the backend account. A self-signed local broker sets MQTT_TLS_INSECURE."""
    client.tls_set(ca_certs=os.getenv("MQTT_CA_CERT") or None)
    if os.getenv("MQTT_TLS_INSECURE", "").strip().lower() in _TRUE_VALUES:
        client.tls_insecure_set(True)
    client.username_pw_set(
        os.getenv("MQTT_USERNAME", "").strip(),
        os.getenv("MQTT_PASSWORD", ""),
    )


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
        print(f"[BACKEND-SUCCESS] Connected to MQTT broker: {broker_host()}")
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


def on_message(client, userdata, msg):
    """Callback triggered when a new message is received from the broker."""
    try:
        # Decode the JSON payload received from the ESP32 (or simulator)
        payload = json.loads(msg.payload.decode("utf-8"))
        if not isinstance(payload, dict):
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
        if msg.topic != expected_topic(field_id):
            print(f"[BACKEND-WARNING] Ignored message from {device_id} on topic {msg.topic}.")
            return

        print(f"\n[BACKEND-RECEIVE] New data intercepted on topic: {msg.topic}")
        # Pretty-print the JSON data
        print(json.dumps(payload, indent=4))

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

        if not broker_is_configured():
            print(
                "[BACKEND-ERROR] MQTT_BROKER, MQTT_USERNAME and MQTT_PASSWORD are required. "
                "The public broker is not used."
            )
            return

        print("[BACKEND-INFO] Starting MQTT subscriber in background...")

        # Background thread that sets devices.battery_status to True/False
        self._monitor = DeviceStatusMonitor()
        self._monitor.start()

        self._client = create_mqtt_client(self._monitor)
        secure_client(self._client)
        # connect_async() does not block the API startup: the connection is made
        # by the loop thread, which also retries when the broker is unreachable
        self._client.connect_async(broker_host(), broker_port(), MQTT_KEEPALIVE_SECONDS)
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
    device_monitor = DeviceStatusMonitor()
    device_monitor.start()

    if not broker_is_configured():
        print(
            "[BACKEND-ERROR] MQTT_BROKER, MQTT_USERNAME and MQTT_PASSWORD are required. "
            "The public broker is not used."
        )
        return

    client = create_mqtt_client(device_monitor)
    secure_client(client)

    print("[BACKEND-INFO] Attempting connection...")
    client.connect(broker_host(), broker_port(), MQTT_KEEPALIVE_SECONDS)

    # loop_forever() blocks the execution and keeps listening indefinitely
    client.loop_forever()


if __name__ == "__main__":
    start_mqtt_listener()
