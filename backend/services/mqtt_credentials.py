"""Usernames, passwords and topics for the private MQTT broker.

Each board logs in as its device id. The password is created when the board is
registered and is stored only as a hash. The backend subscriber has its own
username and password, from the environment, and is not a board.
"""

import os
import secrets

from pwdlib import PasswordHash

password_hash = PasswordHash.recommended()

TOPIC_PREFIX = "agritwin/sensors/field_"
SUBSCRIBE_PREFIX = "agritwin/sensors/"
# Mosquitto access values: 1 read, 2 write, 4 subscribe.
WRITE = 2
BACKEND_ACCESS = {1, 2, 4}


def new_mqtt_password() -> tuple[str, str]:
    """A new random password and the hash that is stored."""
    plain = secrets.token_urlsafe(24)
    return plain, password_hash.hash(plain)


def password_matches(plain: str, stored: str | None) -> bool:
    """True when plain matches the stored hash. A missing hash never matches."""
    if not plain or not stored:
        return False
    try:
        return bool(password_hash.verify(plain, stored))
    except Exception:
        return False


def same_secret(left: str, right: str) -> bool:
    """Constant-time comparison. Different lengths do not match."""
    if not left or not right or len(left) != len(right):
        return False
    return secrets.compare_digest(left, right)


def backend_username() -> str:
    return os.getenv("MQTT_USERNAME", "").strip()


def backend_password() -> str:
    return os.getenv("MQTT_PASSWORD", "")


def is_backend_user(username: str) -> bool:
    return same_secret(username, backend_username())


def backend_login(username: str, password: str) -> bool:
    return is_backend_user(username) and same_secret(password, backend_password())


def expected_topic(field_id: int) -> str:
    """Topic a board of this garden is allowed to publish on."""
    return f"{TOPIC_PREFIX}{field_id}"


def backend_topic_allowed(topic: str) -> bool:
    return topic == "agritwin/sensors/#" or topic.startswith(SUBSCRIBE_PREFIX)


def acl_allowed(*, username: str, topic: str, acc: int, field_id: int | None) -> bool:
    """The backend account may use the sensor topics. A board may only publish its own."""
    if is_backend_user(username):
        return acc in BACKEND_ACCESS and backend_topic_allowed(topic)
    if field_id is None:
        return False
    return acc == WRITE and topic == expected_topic(field_id)
