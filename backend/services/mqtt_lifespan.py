"""
Starts the MQTT subscriber together with the API.

Render (free plan) only runs one web service, so the subscriber cannot be a
separate worker: it is started in the FastAPI lifespan and lives in the same
process as uvicorn. It only starts when MQTT_ENABLED=true, so the tests, the
local backend and the AWS Lambda handler do not open an MQTT connection.
"""

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request

from services.mqtt_subscriber import MqttBackgroundService, is_mqtt_enabled


@asynccontextmanager
async def mqtt_lifespan(app: FastAPI):
    """Starts the MQTT subscriber with the API and stops it on shutdown."""
    mqtt_service = None
    if is_mqtt_enabled():
        mqtt_service = MqttBackgroundService()
        mqtt_service.start()
    else:
        print("[BACKEND-INFO] MQTT subscriber disabled (set MQTT_ENABLED=true to start it)")

    app.state.mqtt_service = mqtt_service
    try:
        yield
    finally:
        if mqtt_service is not None:
            mqtt_service.stop()
        app.state.mqtt_service = None


health_router = APIRouter(tags=["health"])


@health_router.get("/health/mqtt")
def mqtt_health(request: Request):
    """Tells if the MQTT subscriber is running and connected to the broker."""
    mqtt_service = getattr(request.app.state, "mqtt_service", None)
    return {
        "enabled": mqtt_service is not None,
        "connected": mqtt_service is not None and mqtt_service.is_connected,
    }
