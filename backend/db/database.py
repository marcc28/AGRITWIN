import os

import aurora_dsql_asyncpg as dsql
from dotenv import load_dotenv
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from supabase import Client, create_client

from db.schema import Base

load_dotenv()

PRODUCTION = os.getenv("PROD") == "True"

if PRODUCTION:
    # Producció: Aurora DSQL amb autenticació IAM
    DSQL_HOST = os.getenv("DSQL_HOST", "").strip()
    AWS_REGION = os.getenv("REGION", "us-east-1").strip()

    if not DSQL_HOST:
        raise RuntimeError("Falta DSQL_HOST al fitxer .env")

    async def connect_dsql():
        return await dsql.connect(
            host=DSQL_HOST,
            region=AWS_REGION,
            user="admin",
            database="postgres",
        )

    engine = create_async_engine(
        "postgresql+asyncpg://",
        async_creator=connect_dsql,
        pool_pre_ping=True,
        connect_args={"statement_cache_size": 0},
    )

else:
    # Desenvolupament: base de dades local actual
    DATABASE_URL = os.getenv("DATABASE_URL")

    if not DATABASE_URL:
        raise RuntimeError("Falta DATABASE_URL al fitxer .env")

    url = make_url(DATABASE_URL)
    url = url.difference_update_query(["pgbouncer"])

    engine = create_async_engine(
        url,
        pool_pre_ping=True,
        connect_args={} if url.get_backend_name() == "sqlite" else {"statement_cache_size": 0},
    )

AsyncSessionLocal = sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SECRET_KEY")
# print("URL:", SUPABASE_URL) debug
# print("KEY:", None if not SUPABASE_KEY else (len(SUPABASE_KEY), SUPABASE_KEY[:8], SUPABASE_KEY[-4:])) debug
# Initialize Supabase client if credentials exist
if SUPABASE_URL and SUPABASE_KEY:
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
else:
    supabase = None
    print("[WARNING] Supabase credentials not found in .env")


def get_device_field_id(device_id: str) -> int | None:
    """Field of a registered board, or None when the board is not in a garden."""
    if not supabase or not device_id:
        return None

    try:
        response = (
            supabase.table("devices").select("field_id").eq("id", device_id).limit(1).execute()
        )
        rows = response.data or []
        if not rows or rows[0].get("field_id") is None:
            return None
        return int(rows[0]["field_id"])
    except Exception as e:
        print(f"[DATABASE-ERROR] Error reading device {device_id}: {e}")
        return None


def save_telemetry(payload: dict):
    """Function to save MQTT data directly to Supabase"""
    if not supabase:
        print("[DATABASE-ERROR] Cannot save data. Supabase client is not configured.")
        return

    try:
        device_id = payload.get("device_id")
        timestamp = payload.get("timestamp")
        sensors = payload.get("sensors", {})

        # NOTE: Ensure these keys match the exact column names in Supabase
        data_to_insert = {
            "device_id": device_id,
            "timestamp": timestamp,
            "air_temperature_c": sensors.get("air_temperature_c"),
            "air_humidity_percent": sensors.get("air_humidity_percent"),
            "soil_moisture_percent": sensors.get("soil_moisture_percent"),
            "light_intensity_lux": sensors.get("light_intensity_lux"),
        }

        # Insert data into the 'telemetry' table
        supabase.table("telemetry").insert(data_to_insert).execute()
        print(f"[DATABASE-SUCCESS] Telemetry data from {device_id} saved to Supabase!")

    except Exception as e:
        print(f"[DATABASE-ERROR] Error saving telemetry: {e}")


def set_device_battery_status(device_id: str, status: bool) -> bool:
    """Updates devices.battery_status for one device. Returns True when the update worked."""
    if not supabase:
        print("[DATABASE-ERROR] Cannot update device. Supabase client is not configured.")
        return False

    try:
        supabase.table("devices").update({"battery_status": status}).eq("id", device_id).execute()
        return True

    except Exception as e:
        print(f"[DATABASE-ERROR] Error updating battery status of {device_id}: {e}")
        return False


def get_devices_status() -> dict[str, bool]:
    """Returns {device_id: battery_status} for every device registered in Supabase."""
    if not supabase:
        print("[DATABASE-ERROR] Cannot read devices. Supabase client is not configured.")
        return {}

    try:
        response = supabase.table("devices").select("id, battery_status").execute()
        return {row["id"]: bool(row["battery_status"]) for row in response.data}

    except Exception as e:
        print(f"[DATABASE-ERROR] Error reading devices: {e}")
        return {}


def get_board_owner(device_id: str) -> dict | None:
    """Returns the garden, language and push tokens of the owner of a real board."""
    if not supabase:
        print("[DATABASE-ERROR] Cannot read the board owner. Supabase client is not configured.")
        return None

    try:
        device = (
            supabase.table("devices")
            .select("field_id, is_simulated")
            .eq("id", device_id)
            .execute()
            .data
        )
        if not device or device[0]["is_simulated"]:
            return None
        field = (
            supabase.table("fields")
            .select("id, name, user_id")
            .eq("id", device[0]["field_id"])
            .execute()
            .data
        )
        if not field:
            return None
        user_id = field[0]["user_id"]
        profile = (
            supabase.table("user_profile")
            .select("language, notifications_enabled")
            .eq("id", user_id)
            .execute()
            .data
        )
        tokens = supabase.table("push_tokens").select("token").eq("user_id", user_id).execute()
        return {
            "field_id": field[0]["id"],
            "garden": field[0]["name"],
            "language": profile[0]["language"] if profile else None,
            "enabled": profile[0]["notifications_enabled"] if profile else True,
            "tokens": [row["token"] for row in tokens.data],
        }

    except Exception as e:
        print(f"[DATABASE-ERROR] Error reading the owner of {device_id}: {e}")
        return None


def delete_push_tokens(tokens: list[str]) -> None:
    """Removes the push tokens of phones that no longer have the app."""
    if not supabase or not tokens:
        return

    try:
        supabase.table("push_tokens").delete().in_("token", tokens).execute()

    except Exception as e:
        print(f"[DATABASE-ERROR] Error deleting push tokens: {e}")
