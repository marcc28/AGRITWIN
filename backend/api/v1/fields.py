import base64
import binascii
import json
import math
from uuid import UUID as PythonUUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from api.v1.auth import get_current_user
from db import AsyncSessionLocal, User
from db.schema import Field, Zone
from models.fields import (
    DeviceCreate,
    DevicePosition,
    FieldCreate,
    FieldDetailRead,
    FieldDeviceRead,
    FieldRead,
    FieldUpdate,
    ZoneRead,
)
from services.field_geometry_service import (
    BORDER_FIELD_TYPES,
    MAX_AREA,
    field_geometry,
    require_device_point,
    validate_sections,
)
from services.field_zones_service import read_field_zones, save_field_zones
from services.geocode_service import lookup_location, reverse_location
from services.simulated_readings_service import SimulatedReadingsService


def _sql_user_id(session, user_id):
    """Bind UUIDs in raw SQL using the representation expected by the dialect."""
    dialect = getattr(getattr(getattr(session, "bind", None), "dialect", None), "name", None)
    if dialect == "sqlite" and isinstance(user_id, PythonUUID):
        return user_id.hex
    return user_id


router = APIRouter()

FIELD_COLUMNS = (
    "fields.id, fields.name, fields.location, fields.lat, fields.lon, "
    "fields.field_type, fields.soil_type, fields.size_m2, fields.boundary, fields.excluded_zones, fields.photo_data"
)
FIELD_LIST_COLUMNS = FIELD_COLUMNS.removesuffix(", fields.photo_data")
SELECT_PREFIX = "SELECT "
FIELD_NOT_FOUND = "Field not found"
DEVICE_NOT_FOUND = "Device not found"
DEVICE_CONFLICT = "This device is already registered"
# Only real devices are counted: the simulated device of a garden is hidden.
DEVICE_COUNTS = (
    ", COALESCE(SUM(CASE WHEN devices.is_simulated IS FALSE THEN 1 ELSE 0 END), 0) "
    "AS device_count, "
    "COALESCE(SUM(CASE WHEN devices.is_simulated IS FALSE "
    "AND devices.battery_status IS TRUE THEN 1 ELSE 0 END), 0) "
    "AS devices_online "
)
REAL_DEVICE = "is_simulated IS FALSE"
HTTP_400 = {400: {"description": "Invalid request"}}
HTTP_404 = {404: {"description": "Not found"}}
HTTP_409 = {409: {"description": "Conflict"}}


class FieldAccessError(Exception):
    pass


def _read_boundary(value):
    return json.loads(value) if isinstance(value, str) else value


def _clean_photo(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        header, encoded = value.split(",", 1)
        mime = header.removeprefix("data:").removesuffix(";base64")
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("Invalid image") from None
    valid = (
        (
            mime == "image/jpeg"
            and len(data) > 20
            and data.startswith(b"\xff\xd8\xff")
            and data.endswith(b"\xff\xd9")
        )
        or (
            mime == "image/png"
            and len(data) >= 24
            and data.startswith(b"\x89PNG\r\n\x1a\n")
            and data[12:16] == b"IHDR"
            and data.endswith(b"IEND\xaeB`\x82")
        )
        or (
            mime == "image/webp"
            and len(data) >= 16
            and data.startswith(b"RIFF")
            and data[8:12] == b"WEBP"
            and int.from_bytes(data[4:8], "little") + 8 == len(data)
        )
    )
    if not valid or len(data) > 5 * 1024 * 1024:
        raise ValueError("Image must be JPEG, PNG or WebP, at most 5 MB")
    return value


def _read_field(
    row, sections: list[dict] | None = None, planting_history: list[dict] | None = None
) -> FieldRead:
    device_count = int(row.device_count)
    return FieldRead(
        id=row.id,
        name=row.name,
        location=row.location,
        lat=row.lat,
        lon=row.lon,
        field_type=row.field_type,
        soil_type=row.soil_type,
        size_m2=row.size_m2,
        device_count=device_count,
        boundary=_read_boundary(getattr(row, "boundary", None)),
        excluded_zones=_read_boundary(getattr(row, "excluded_zones", None)) or [],
        sections=sections or [],
        planting_history=planting_history or [],
        photo_data=getattr(row, "photo_data", None),
        devices_online=int(getattr(row, "devices_online", 0) or 0),
        simulated_data=device_count == 0,
    )


def _clean_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned:
        raise ValueError("Name is required")
    if len(cleaned) > 100:
        raise ValueError("Name must contain at most 100 characters")
    return cleaned


def _require_field_data(body, size_m2, lat, lon):
    if not (body.location and body.location.strip()) and lat is None:
        raise ValueError("An address or map coordinates are required")
    if body.field_type not in {*BORDER_FIELD_TYPES, "home_garden"}:
        raise ValueError("A valid field type is required")
    if size_m2 is None:
        raise ValueError("Area is required")
    if body.soil_type not in {None, "loam", "clay", "sandy"}:
        raise ValueError("Invalid soil type")


def _device_read(row) -> FieldDeviceRead:
    return FieldDeviceRead(
        id=row.id,
        battery_status=bool(row.battery_status),
        brand=row.brand,
        serial_number=row.serial_number,
        lat=getattr(row, "lat", None),
        lon=getattr(row, "lon", None),
    )


async def _place_device(session, field_id: int, lat: float | None, lon: float | None):
    """Checks a board position. No coordinates means the board is not placed."""
    if lat is None and lon is None:
        return None, None
    try:
        lat, lon = _clean_coords(lat, lon)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None
    result = await session.execute(
        text("SELECT boundary, excluded_zones FROM fields WHERE id = :field_id"),
        {"field_id": field_id},
    )
    row = result.one()
    try:
        require_device_point(
            {"lat": lat, "lon": lon},
            _read_boundary(row.boundary),
            _read_boundary(row.excluded_zones) or [],
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None
    return lat, lon


def _clean_coords(
    lat: float | None,
    lon: float | None,
) -> tuple[float | None, float | None]:
    if lat is None and lon is None:
        return None, None
    if lat is None or lon is None:
        raise ValueError("Latitude and longitude must be sent together")
    if not math.isfinite(lat) or lat < -90 or lat > 90:
        raise ValueError("Latitude is invalid")
    if not math.isfinite(lon) or lon < -180 or lon > 180:
        raise ValueError("Longitude is invalid")
    return lat, lon


def _clean_size(size_m2: float | None) -> float | None:
    if size_m2 is None:
        return None
    if not math.isfinite(size_m2) or size_m2 < 0.01 or size_m2 > MAX_AREA:
        raise ValueError("Size must be positive and below 100000000 square metres")
    return size_m2


async def _load_field(session, field_id: int, user_id) -> FieldRead:
    read = await session.execute(
        text(
            SELECT_PREFIX + FIELD_COLUMNS + DEVICE_COUNTS + "FROM fields "
            "LEFT JOIN devices ON devices.field_id = fields.id "
            "WHERE fields.id = :field_id AND "
            "fields.user_id = :user_id "
            "GROUP BY fields.id"
        ),
        {
            "field_id": field_id,
            "user_id": _sql_user_id(session, user_id),
        },
    )
    sections, planting_history = await read_field_zones(session, field_id)
    return _read_field(read.one(), sections, planting_history)


@router.get("/geocode", responses=HTTP_404)
async def geocode_location(
    q: str = "",
    current_user: User = Depends(get_current_user),
) -> dict:
    _ = current_user
    result = await run_in_threadpool(lookup_location, q)
    if not result:
        raise HTTPException(status_code=404, detail="Location not found")
    return result


@router.get("/reverse-geocode", responses=HTTP_404)
async def reverse_geocode_location(
    lat: float = Query(ge=-90, le=90, allow_inf_nan=False),
    lon: float = Query(ge=-180, le=180, allow_inf_nan=False),
    current_user: User = Depends(get_current_user),
) -> dict:
    _ = current_user
    result = await run_in_threadpool(reverse_location, lat, lon)
    if not result:
        raise HTTPException(status_code=404, detail="Address not found for this location")
    return result


@router.get("/fields")
async def list_fields(
    current_user: User = Depends(get_current_user),
) -> list[FieldRead]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text(
                SELECT_PREFIX + FIELD_LIST_COLUMNS + DEVICE_COUNTS + "FROM fields "
                "LEFT JOIN devices ON devices.field_id = fields.id "
                "WHERE fields.user_id = :user_id "
                "GROUP BY fields.id "
                "ORDER BY fields.id"
            ),
            {"user_id": _sql_user_id(session, current_user.id)},
        )
        rows = result.all()
        fields = []
        for row in rows:
            sections, history = await read_field_zones(session, row.id)
            fields.append(_read_field(row, sections, history))
        return fields


@router.post("/fields", responses=HTTP_400)
async def create_field(
    body: FieldCreate,
    current_user: User = Depends(get_current_user),
) -> FieldRead:
    try:
        name = _clean_name(body.name)
        lat, lon = _clean_coords(body.lat, body.lon)
        size_m2 = _clean_size(body.size_m2)
        boundary = None
        excluded_zones = [[p.model_dump() for p in zone] for zone in body.excluded_zones]
        if excluded_zones and body.boundary is None:
            raise ValueError("Exclusions require a field boundary")
        if body.boundary is not None:
            if body.field_type not in BORDER_FIELD_TYPES:
                raise ValueError("This field type does not support a boundary")
            boundary = [point.model_dump() for point in body.boundary]
            size_m2, lat, lon = field_geometry(boundary, excluded_zones)
        if body.sections is not None:
            validate_sections(
                boundary,
                excluded_zones,
                [section.model_dump(exclude={"id"}) for section in body.sections],
            )
        _require_field_data(body, size_m2, lat, lon)
        photo_data = _clean_photo(body.photo_data)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text(
                "INSERT INTO fields (user_id, name, location, lat, lon, "
                "field_type, soil_type, size_m2, boundary, excluded_zones, photo_data) "
                "VALUES (:user_id, :name, :location, :lat, :lon, "
                ":field_type, :soil_type, :size_m2, :boundary, :excluded_zones, :photo_data) "
                "RETURNING fields.id"
            ),
            {
                "user_id": _sql_user_id(session, current_user.id),
                "name": name,
                "location": body.location.strip()
                if body.location and body.location.strip()
                else None,
                "lat": lat,
                "lon": lon,
                "field_type": body.field_type,
                "soil_type": body.soil_type,
                "size_m2": size_m2,
                "boundary": json.dumps(boundary) if boundary is not None else None,
                "excluded_zones": json.dumps(excluded_zones),
                "photo_data": photo_data,
            },
        )
        created = result.one()
        try:
            await save_field_zones(
                session,
                created.id,
                [section.model_dump() for section in body.sections],
                boundary,
                [record.model_dump() for record in body.planting_history],
            )
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        # A new garden has no device yet: it starts with simulated readings.
        await SimulatedReadingsService(session).ensure_for_field(created.id)
        await session.commit()
        return await _load_field(session, created.id, current_user.id)


@router.get("/fields/{field_id}", responses=HTTP_404)
async def get_field(
    field_id: int,
    current_user: User = Depends(get_current_user),
) -> FieldDetailRead:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text(
                SELECT_PREFIX + FIELD_COLUMNS + " FROM fields "
                "WHERE fields.id = :field_id AND "
                "fields.user_id = :user_id"
            ),
            {
                "field_id": field_id,
                "user_id": _sql_user_id(session, current_user.id),
            },
        )
        row = result.one_or_none()
        if not row:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND)

        devices_result = await session.execute(
            text(
                SELECT_PREFIX + "id, battery_status, brand, serial_number, lat, lon "
                "FROM devices WHERE field_id = :field_id AND " + REAL_DEVICE + " ORDER BY id"
            ),
            {"field_id": field_id},
        )
        devices = devices_result.all()
        sections, planting_history = await read_field_zones(session, field_id)

    return FieldDetailRead(
        id=row.id,
        name=row.name,
        location=row.location,
        lat=row.lat,
        lon=row.lon,
        field_type=row.field_type,
        soil_type=row.soil_type,
        size_m2=row.size_m2,
        device_count=len(devices),
        boundary=_read_boundary(getattr(row, "boundary", None)),
        excluded_zones=_read_boundary(getattr(row, "excluded_zones", None)) or [],
        sections=sections,
        planting_history=planting_history,
        photo_data=getattr(row, "photo_data", None),
        devices_online=sum(1 for device in devices if device.battery_status),
        simulated_data=not devices,
        devices=[_device_read(device) for device in devices],
    )


@router.get("/fields/{field_id}/zones", response_model=list[ZoneRead], responses=HTTP_404)
async def list_field_zones(
    field_id: int,
    current_user: User = Depends(get_current_user),
) -> list[ZoneRead]:
    async with AsyncSessionLocal() as session:
        await _require_owned_field(session, field_id, current_user.id)
        result = await session.execute(
            select(Zone).where(Zone.field_id == field_id).order_by(Zone.id)
        )
        return [
            ZoneRead.model_validate(
                {
                    "id": zone.id,
                    "field_id": zone.field_id,
                    "name": zone.name,
                    "points": zone.points,
                    "is_virtual": zone.is_virtual,
                }
            )
            for zone in result.scalars().all()
        ]


@router.delete(
    "/fields/{field_id}/zones/{zone_id}",
    status_code=204,
    responses=HTTP_400 | HTTP_404,
)
async def delete_field_zone(
    field_id: int,
    zone_id: int,
    current_user: User = Depends(get_current_user),
) -> None:
    async with AsyncSessionLocal() as session:
        await _require_owned_field(session, field_id, current_user.id)
        result = await session.execute(
            select(Zone).where(Zone.field_id == field_id).order_by(Zone.id)
        )
        zones = list(result.scalars().all())
        zone = next((item for item in zones if item.id == zone_id), None)
        if zone is None:
            raise HTTPException(status_code=404, detail="Zone not found")
        if zone.is_virtual:
            raise HTTPException(
                status_code=400,
                detail="The whole-field zone cannot be deleted",
            )

        real_zones = [item for item in zones if not item.is_virtual]
        has_virtual_zone = any(item.is_virtual for item in zones)
        if len(real_zones) == 1 and not has_virtual_zone:
            field_result = await session.execute(select(Field.boundary).where(Field.id == field_id))
            boundary = _read_boundary(field_result.scalar_one_or_none()) or []
            session.add(
                Zone(
                    field_id=field_id,
                    name="Whole field",
                    points=boundary,
                    is_virtual=True,
                )
            )

        await session.delete(zone)
        await session.commit()


async def _require_owned_field(session, field_id: int, user_id) -> None:
    result = await session.execute(
        text(
            SELECT_PREFIX
            + "fields.id FROM fields WHERE fields.id = :field_id AND fields.user_id = :user_id"
        ),
        {"field_id": field_id, "user_id": _sql_user_id(session, user_id)},
    )
    if result.one_or_none() is None:
        raise FieldAccessError()


@router.post(
    "/fields/{field_id}/devices",
    responses=HTTP_400 | HTTP_404 | HTTP_409,
)
async def create_device(
    field_id: int,
    body: DeviceCreate,
    current_user: User = Depends(get_current_user),
) -> FieldDeviceRead:
    device_id = body.id.strip()
    brand = body.brand.strip()
    serial = body.serial_number.strip()
    if not device_id or not brand or not serial:
        raise HTTPException(
            status_code=400,
            detail="Device id, brand and serial number are required",
        )

    async with AsyncSessionLocal() as session:
        try:
            await _require_owned_field(session, field_id, current_user.id)
        except FieldAccessError:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND) from None
        lat, lon = await _place_device(session, field_id, body.lat, body.lon)
        try:
            await session.execute(
                text(
                    "INSERT INTO devices "
                    "(id, field_id, brand, serial_number, lat, lon) "
                    "VALUES (:id, :field_id, :brand, :serial_number, :lat, :lon)"
                ),
                {
                    "id": device_id,
                    "field_id": field_id,
                    "brand": brand,
                    "serial_number": serial,
                    "lat": lat,
                    "lon": lon,
                },
            )
            # The first real device replaces the simulated data of the garden.
            # Same transaction: if the insert fails, nothing is removed.
            await SimulatedReadingsService(session).remove_for_field(field_id)
            await session.commit()
        except IntegrityError:
            await session.rollback()
            raise HTTPException(
                status_code=409,
                detail=DEVICE_CONFLICT,
            ) from None

    return FieldDeviceRead(
        id=device_id,
        battery_status=False,
        brand=brand,
        serial_number=serial,
        lat=lat,
        lon=lon,
    )


class DeviceUpdate(BaseModel):
    brand: str
    serial_number: str


@router.put(
    "/fields/{field_id}/devices/{device_id}",
    responses=HTTP_400 | HTTP_404 | HTTP_409,
)
async def update_device(
    field_id: int,
    device_id: str,
    body: DeviceUpdate,
    current_user: User = Depends(get_current_user),
) -> FieldDeviceRead:
    brand = body.brand.strip()
    serial = body.serial_number.strip()
    if not brand or not serial:
        raise HTTPException(
            status_code=400,
            detail="Device brand and serial number are required",
        )

    async with AsyncSessionLocal() as session:
        try:
            await _require_owned_field(session, field_id, current_user.id)
        except FieldAccessError:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND) from None
        try:
            result = await session.execute(
                text(
                    "UPDATE devices SET brand = :brand, "
                    "serial_number = :serial_number "
                    "WHERE id = :id AND field_id = :field_id AND " + REAL_DEVICE + " "
                    "RETURNING id, battery_status, brand, serial_number"
                ),
                {
                    "brand": brand,
                    "serial_number": serial,
                    "id": device_id,
                    "field_id": field_id,
                },
            )
            row = result.one_or_none()
            if not row:
                raise HTTPException(status_code=404, detail=DEVICE_NOT_FOUND)
            await session.commit()
        except IntegrityError:
            await session.rollback()
            raise HTTPException(
                status_code=409,
                detail=DEVICE_CONFLICT,
            ) from None

    return _device_read(row)


@router.put(
    "/fields/{field_id}/devices/{device_id}/position",
    responses=HTTP_400 | HTTP_404,
)
async def place_device(
    field_id: int,
    device_id: str,
    body: DevicePosition,
    current_user: User = Depends(get_current_user),
) -> FieldDeviceRead:
    """Saves where a board already linked to this field sits on the map."""
    async with AsyncSessionLocal() as session:
        try:
            await _require_owned_field(session, field_id, current_user.id)
        except FieldAccessError:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND) from None
        lat, lon = await _place_device(session, field_id, body.lat, body.lon)
        result = await session.execute(
            text(
                "UPDATE devices SET lat = :lat, lon = :lon "
                "WHERE id = :id AND field_id = :field_id AND " + REAL_DEVICE + " "
                "RETURNING id, battery_status, brand, serial_number, lat, lon"
            ),
            {"lat": lat, "lon": lon, "id": device_id, "field_id": field_id},
        )
        row = result.one_or_none()
        if not row:
            raise HTTPException(status_code=404, detail=DEVICE_NOT_FOUND)
        await session.commit()
    return _device_read(row)


@router.delete(
    "/fields/{field_id}/devices/{device_id}",
    responses=HTTP_404,
)
async def delete_device(
    field_id: int,
    device_id: str,
    current_user: User = Depends(get_current_user),
) -> dict:
    async with AsyncSessionLocal() as session:
        try:
            await _require_owned_field(session, field_id, current_user.id)
        except FieldAccessError:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND) from None
        result = await session.execute(
            text(
                "DELETE FROM devices WHERE id = :id AND field_id = :field_id AND "
                + REAL_DEVICE
                + " RETURNING id"
            ),
            {"id": device_id, "field_id": field_id},
        )
        deleted = result.one_or_none()
        if not deleted:
            raise HTTPException(status_code=404, detail=DEVICE_NOT_FOUND)
        await session.commit()

    return {"ok": True}


@router.delete("/fields/{field_id}", responses=HTTP_404)
async def delete_field(
    field_id: int,
    current_user: User = Depends(get_current_user),
) -> dict:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            text(
                "DELETE FROM fields WHERE fields.id = :field_id AND "
                "fields.user_id = :user_id RETURNING fields.id"
            ),
            {"field_id": field_id, "user_id": _sql_user_id(session, current_user.id)},
        )
        if result.one_or_none() is None:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND)
        await session.commit()

    return {"ok": True}


@router.put("/fields/{field_id}", responses=HTTP_400 | HTTP_404)
async def update_field(
    field_id: int,
    body: FieldUpdate,
    current_user: User = Depends(get_current_user),
) -> FieldRead:
    try:
        name = _clean_name(body.name)
        lat, lon = _clean_coords(body.lat, body.lon)
        size_m2 = _clean_size(body.size_m2)
        geometry_sent = "boundary" in body.model_fields_set
        excluded_zones = [[p.model_dump() for p in zone] for zone in body.excluded_zones]
        if excluded_zones and body.boundary is None:
            raise ValueError("Exclusions require a field boundary")
        boundary = [p.model_dump() for p in body.boundary] if body.boundary is not None else None
        coordinates = ""
        parameters = {
            "name": name,
            "location": body.location.strip() if body.location and body.location.strip() else None,
            "field_type": body.field_type,
            "soil_type": body.soil_type,
            "size_m2": size_m2,
            "field_id": field_id,
            "user_id": current_user.id,
        }
        if boundary is not None:
            if body.field_type not in BORDER_FIELD_TYPES:
                raise ValueError("This field type does not support a boundary")
            size_m2, lat, lon = field_geometry(boundary, excluded_zones)
            parameters.update(size_m2=size_m2, lat=lat, lon=lon)
            coordinates = "lat = :lat, lon = :lon, "
        elif "lat" in body.model_fields_set or "lon" in body.model_fields_set:
            coordinates = "lat = :lat, lon = :lon, "
            parameters.update(lat=lat, lon=lon)
        if body.sections is not None:
            validate_sections(
                boundary,
                excluded_zones,
                [section.model_dump(exclude={"id"}) for section in body.sections],
            )
        _require_field_data(body, size_m2, lat, lon)
        if "photo_data" in body.model_fields_set:
            parameters["photo_data"] = _clean_photo(body.photo_data)
        if geometry_sent:
            geometry = "boundary = :boundary, excluded_zones = :excluded_zones, "
            parameters.update(
                boundary=json.dumps(boundary) if boundary is not None else None,
                excluded_zones=json.dumps(excluded_zones),
            )
        else:
            geometry = (
                "boundary = CASE WHEN field_type = :field_type AND size_m2 = :size_m2 THEN boundary ELSE NULL END, "
                "excluded_zones = CASE WHEN field_type = :field_type AND size_m2 = :size_m2 THEN excluded_zones ELSE NULL END, "
            )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    async with AsyncSessionLocal() as session:
        parameters["user_id"] = _sql_user_id(session, current_user.id)
        result = await session.execute(
            text(
                "UPDATE fields SET "
                + geometry
                + coordinates
                + ("photo_data = :photo_data, " if "photo_data" in body.model_fields_set else "")
                + "name = :name, location = :location, field_type = :field_type, "
                "soil_type = :soil_type, size_m2 = :size_m2 "
                "WHERE fields.id = :field_id AND fields.user_id = :user_id RETURNING fields.id"
            ),
            parameters,
        )
        if result.one_or_none() is None:
            raise HTTPException(status_code=404, detail=FIELD_NOT_FOUND)
        try:
            if body.sections is not None or body.planting_history is not None:
                existing_sections, _ = await read_field_zones(session, field_id)
                await save_field_zones(
                    session,
                    field_id,
                    [section.model_dump() for section in body.sections]
                    if body.sections is not None
                    else existing_sections,
                    boundary,
                    [record.model_dump() for record in body.planting_history]
                    if body.planting_history is not None
                    else None,
                )
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        await session.commit()
        return await _load_field(session, field_id, current_user.id)
