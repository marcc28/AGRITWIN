from pydantic import BaseModel
from pydantic import Field as PydanticField


class BoundaryPoint(BaseModel):
    lat: float = PydanticField(ge=-90, le=90, allow_inf_nan=False, strict=True)
    lon: float = PydanticField(ge=-180, le=180, allow_inf_nan=False, strict=True)


class FieldSection(BaseModel):
    id: int | None = None
    name: str = PydanticField(min_length=1, max_length=80)
    points: list[BoundaryPoint] = PydanticField(min_length=3, max_length=200)


class ZoneRead(BaseModel):
    id: int
    field_id: int
    name: str
    points: list[BoundaryPoint]
    is_virtual: bool


class PlantingRecord(BaseModel):
    crop: str = PydanticField(min_length=1, max_length=100)
    fao_id: str | None = None
    period: str
    section: str | None = None


class FieldRead(BaseModel):
    id: int
    name: str
    location: str | None
    lat: float | None
    lon: float | None
    field_type: str | None
    soil_type: str | None
    size_m2: float | None
    device_count: int
    boundary: list[BoundaryPoint] | None = None
    excluded_zones: list[list[BoundaryPoint]] = PydanticField(default_factory=list)
    sections: list[FieldSection] = PydanticField(default_factory=list)
    planting_history: list[PlantingRecord] = PydanticField(default_factory=list)
    photo_data: str | None = None
    devices_online: int = 0
    # True while the garden has no real device: the dashboard shows simulated readings.
    simulated_data: bool = False


class FieldCreate(BaseModel):
    boundary: list[BoundaryPoint] | None = PydanticField(default=None, max_length=200)
    excluded_zones: list[list[BoundaryPoint]] = PydanticField(default_factory=list, max_length=20)
    sections: list[FieldSection] = PydanticField(default_factory=list, max_length=20)
    planting_history: list[PlantingRecord] = PydanticField(default_factory=list, max_length=500)
    photo_data: str | None = None
    name: str
    location: str | None = PydanticField(default=None, max_length=255)
    lat: float | None = None
    lon: float | None = None
    field_type: str | None = None
    soil_type: str | None = None
    size_m2: float | None = None


class FieldUpdate(BaseModel):
    boundary: list[BoundaryPoint] | None = PydanticField(default=None, max_length=200)
    excluded_zones: list[list[BoundaryPoint]] = PydanticField(default_factory=list, max_length=20)
    sections: list[FieldSection] | None = PydanticField(default=None, max_length=20)
    planting_history: list[PlantingRecord] | None = PydanticField(default=None, max_length=500)
    photo_data: str | None = None
    name: str
    location: str | None = PydanticField(default=None, max_length=255)
    lat: float | None = None
    lon: float | None = None
    field_type: str | None = None
    soil_type: str | None = None
    size_m2: float | None = None


class FieldDeviceRead(BaseModel):
    id: str
    battery_status: bool
    brand: str | None = None
    serial_number: str | None = None
    lat: float | None = None
    lon: float | None = None


class DeviceCreate(BaseModel):
    id: str
    brand: str
    serial_number: str
    lat: float | None = None
    lon: float | None = None


class DevicePosition(BaseModel):
    lat: float
    lon: float


class FieldDetailRead(FieldRead):
    devices: list[FieldDeviceRead]
