import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID as PyUUID
from uuid import uuid4

from sqlalchemy import (
    JSON,
    UUID,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# PostgreSQL: JSONB. SQLite: JSON.
JSONType = JSON().with_variant(JSONB(), "postgresql")

# BIGINT in PostgreSQL, INTEGER in SQLite so autoincrement works locally.
BigIntType = BigInteger().with_variant(Integer, "sqlite")


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )
    username: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
        default=datetime.utcnow,
    )
    auth_providers: Mapped[list["UserAuthProvider"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    profile: Mapped["UserProfile | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    consents: Mapped[list["UserConsent"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    account_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="client",
        server_default=text("'client'"),
    )
    fields: Mapped[list["Field"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    provider_profile: Mapped["Provider | None"] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Provider(Base):
    __tablename__ = "providers"
    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    tax_id: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        unique=True,
    )
    business_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    phone: Mapped[str | None] = mapped_column(
        String(30),
        nullable=True,
    )
    address: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    postal_code: Mapped[str | None] = mapped_column(
        String(10),
        nullable=True,
    )
    city: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )
    province: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
        default=datetime.utcnow,
    )
    user: Mapped["User"] = relationship(
        back_populates="provider_profile",
    )


class UserProfile(Base):
    __tablename__ = "user_profile"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    language: Mapped[str] = mapped_column(
        String(50), nullable=False, default="ca", server_default=text("'ca'")
    )
    units: Mapped[str] = mapped_column(
        String(50), nullable=False, default="metric", server_default=text("'metric'")
    )
    notifications_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("TRUE")
    )
    weather_alerts_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("TRUE")
    )
    irrigation_alerts_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("TRUE")
    )
    theme: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="system",
    )

    user: Mapped["User"] = relationship(back_populates="profile")


class UserConsent(Base):
    __tablename__ = "user_consents"
    __table_args__ = (Index("idx_user_consents_user_id", "user_id"),)

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )
    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    document_version: Mapped[str] = mapped_column(String(50), nullable=False)
    accepted_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    user: Mapped["User"] = relationship(back_populates="consents")


class UserAuthProvider(Base):
    __tablename__ = "user_auth_providers"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    provider: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    provider_user_id: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    user: Mapped["User"] = relationship(
        back_populates="auth_providers",
    )

    __table_args__ = (
        UniqueConstraint(
            "provider",
            "provider_user_id",
            name="uq_provider_user",
        ),
    )


class SocialAuthTicket(Base):
    """Short-lived, one-time handoff from an OAuth browser flow to the app."""

    __tablename__ = "social_auth_tickets"
    __table_args__ = (Index("idx_social_auth_tickets_expires_at", "expires_at"),)

    ticket: Mapped[str] = mapped_column(String(128), primary_key=True)
    provider: Mapped[str] = mapped_column(String(50), nullable=False)
    provider_user_id: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255))
    display_name: Mapped[str | None] = mapped_column(String(255))
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
        default=datetime.utcnow,
    )


class Anunce(Base):
    __tablename__ = "anunces"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    subtile: Mapped[str | None] = mapped_column(String(255))
    agent: Mapped[str | None] = mapped_column(String(255))
    content: Mapped[str | None] = mapped_column(Text)
    image_url: Mapped[str | None] = mapped_column(
        String(1000),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )


class ConteMercat(Base):
    __tablename__ = "conte_mercat"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    product: Mapped[str] = mapped_column(String(255), nullable=False)

    tecnical_name: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Optional free text written by the provider. An empty value is stored as NULL.
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)

    price_per_kg: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)

    left_units: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )

    is_hidden: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("FALSE"),
    )
    image_urls: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    created_by: Mapped[PyUUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    basket_items: Mapped[list["BasketItem"]] = relationship(
        back_populates="product",
        passive_deletes=True,
    )
    # Loaded with the product, so every product response shows its offer.
    promotion: Mapped["ProductPromotion | None"] = relationship(
        back_populates="product",
        uselist=False,
        lazy="selectin",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ProductPromotion(Base):
    """The only promotion of a product. Removing it keeps the product."""

    __tablename__ = "product_promotions"
    __table_args__ = (
        CheckConstraint(
            "type IN ('two_for_one', 'three_for_one', 'percent_20', 'percent_50')",
            name="chk_product_promotions_type",
        ),
        CheckConstraint("ends_on >= starts_on", name="chk_product_promotions_dates"),
    )

    # The product is the key: a product cannot have a second promotion.
    product_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("conte_mercat.id", ondelete="CASCADE"),
        primary_key=True,
    )
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    starts_on: Mapped[date] = mapped_column(Date, nullable=False)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    product: Mapped["ConteMercat"] = relationship(back_populates="promotion")


class ProductManager(Base):
    __tablename__ = "product_managers"

    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )


class Basket(Base):
    __tablename__ = "baskets"

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    items: Mapped[list["BasketItem"]] = relationship(
        back_populates="basket",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class BasketItem(Base):
    __tablename__ = "basket_items"

    __table_args__ = (
        UniqueConstraint(
            "basket_id",
            "product_id",
            name="uq_basket_product",
        ),
        Index(
            "idx_basket_items_basket_id",
            "basket_id",
        ),
    )

    id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    basket_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("baskets.id", ondelete="CASCADE"),
        nullable=False,
    )

    product_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("conte_mercat.id"),
        nullable=False,
    )

    quantity: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )

    basket: Mapped["Basket"] = relationship(
        back_populates="items",
    )

    product: Mapped["ConteMercat"] = relationship(
        back_populates="basket_items",
    )


class Field(Base):
    """A piece of land owned by a user."""

    __tablename__ = "fields"
    __table_args__ = (
        CheckConstraint(
            "lat IS NULL OR lat BETWEEN -90 AND 90",
            name="chk_fields_lat",
        ),
        CheckConstraint(
            "lon IS NULL OR lon BETWEEN -180 AND 180",
            name="chk_fields_lon",
        ),
        CheckConstraint(
            "size_m2 IS NULL OR size_m2 > 0",
            name="chk_fields_size",
        ),
        Index("idx_fields_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(BigIntType, primary_key=True, autoincrement=True)
    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    location: Mapped[str | None] = mapped_column(String(255))
    lat: Mapped[float | None] = mapped_column(Float)
    lon: Mapped[float | None] = mapped_column(Float)
    field_type: Mapped[str | None] = mapped_column(String(50))
    soil_type: Mapped[str | None] = mapped_column(String(50))
    size_m2: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    boundary: Mapped[list[dict] | None] = mapped_column(JSONType)
    excluded_zones: Mapped[list[list[dict]] | None] = mapped_column(JSONType)
    photo_data: Mapped[str | None] = mapped_column(Text)
    # When Gemini last reviewed this garden's tasks (see TaskService).
    ai_checked_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    user: Mapped["User"] = relationship(back_populates="fields")
    devices: Mapped[list["Device"]] = relationship(
        back_populates="field",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    weather: Mapped["WeatherCache | None"] = relationship(
        back_populates="field",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    field_crops: Mapped[list["FieldCrop"]] = relationship(
        back_populates="field",
        cascade="all, delete-orphan",
    )
    zones: Mapped[list["Zone"]] = relationship(
        back_populates="field",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Zone.id",
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": str(self.user_id),
            "name": self.name,
            "location": self.location,
            "lat": self.lat,
            "lon": self.lon,
            "field_type": self.field_type,
            "soil_type": self.soil_type,
            "size_m2": float(self.size_m2) if self.size_m2 is not None else None,
            "boundary": self.boundary,
            "excluded_zones": self.excluded_zones or [],
            "sections": [],
            "planting_history": [],
            "photo_data": self.photo_data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Device(Base):
    """An Arduino/ESP32 device installed in a field."""

    __tablename__ = "devices"
    __table_args__ = (Index("idx_devices_field_id", "field_id"),)

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )
    brand: Mapped[str | None] = mapped_column(String(100))
    serial_number: Mapped[str | None] = mapped_column(String(100), unique=True)
    warranty_until: Mapped[datetime | None] = mapped_column(Date)
    # Binary battery status:
    #   True  (1) = board on and connected
    #   False (0) = battery empty OR board not connected to the Internet
    # A board with an empty battery cannot report False itself: the backend
    # sets it when it stops receiving telemetry from the board.
    battery_status: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("FALSE")
    )
    # True for the device the backend creates for a garden without real
    # devices, so the garden can show simulated readings. It is deleted, with
    # its readings, when the first real device is registered in the garden.
    is_simulated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("FALSE")
    )
    # Where the board sits inside the field. Empty until the person who adds
    # it marks the spot. A home garden has no outline, so it stays empty.
    lat: Mapped[float | None] = mapped_column(Float)
    lon: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )

    field: Mapped["Field"] = relationship(back_populates="devices")
    telemetry: Mapped[list["Telemetry"]] = relationship(
        back_populates="device",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Telemetry(Base):
    """Sensor readings received through MQTT."""

    __tablename__ = "telemetry"
    __table_args__ = (Index("idx_telemetry_device_timestamp", "device_id", "timestamp"),)

    id: Mapped[int] = mapped_column(BigIntType, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(
        String(255),
        ForeignKey("devices.id", ondelete="CASCADE"),
        nullable=False,
    )
    timestamp: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    air_temperature_c: Mapped[Decimal | None] = mapped_column(Numeric)
    air_humidity_percent: Mapped[Decimal | None] = mapped_column(Numeric)
    soil_moisture_percent: Mapped[Decimal | None] = mapped_column(Numeric)
    light_intensity_lux: Mapped[Decimal | None] = mapped_column(Numeric)

    device: Mapped["Device"] = relationship(back_populates="telemetry")


class WeatherCache(Base):
    """Latest cached forecast and alert for a field."""

    __tablename__ = "weather_cache"

    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        primary_key=True,
    )
    forecast_rain_mm: Mapped[Decimal | None] = mapped_column(Numeric)
    forecast_temperature_c: Mapped[Decimal | None] = mapped_column(Numeric)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )
    forecast_days: Mapped[Any | None] = mapped_column(JSONType)
    alert_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("FALSE")
    )
    alert_type: Mapped[str | None] = mapped_column(String(50))
    alert_message: Mapped[str | None] = mapped_column(Text)
    # Alert types already sent to the phone, so the same alert is not sent twice.
    alert_notified: Mapped[str | None] = mapped_column(String(50))

    field: Mapped["Field"] = relationship(back_populates="weather")


class Crop(Base):
    __tablename__ = "crops"

    id: Mapped[int] = mapped_column(
        BigIntType,
        primary_key=True,
        autoincrement=True,
    )

    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        unique=True,
    )

    scientific_name: Mapped[str | None] = mapped_column(String(150))
    category: Mapped[str | None] = mapped_column(String(100))
    fao_id: Mapped[str | None] = mapped_column(String(32), unique=True)
    aliases: Mapped[list[str]] = mapped_column(
        JSONType, nullable=False, default=list, server_default=text("'[]'")
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class Zone(Base):
    __tablename__ = "zones"
    __table_args__ = (
        Index("idx_zones_field_id", "field_id"),
        UniqueConstraint("field_id", "name", name="uq_zones_field_name"),
        UniqueConstraint("id", "field_id", name="uq_zones_id_field"),
    )

    id: Mapped[int] = mapped_column(
        BigIntType,
        primary_key=True,
        autoincrement=True,
    )

    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )

    name: Mapped[str] = mapped_column(String(80), nullable=False)

    points: Mapped[list[dict]] = mapped_column(
        JSONType,
        nullable=False,
        default=list,
        server_default=text("'[]'"),
    )

    is_virtual: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("FALSE"),
    )

    field: Mapped["Field"] = relationship(
        back_populates="zones",
    )

    crops: Mapped["FieldCrop | None"] = relationship(
        back_populates="zone",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class FieldCrop(Base):
    """One current crop and its history for one zone (legacy Python name)."""

    __tablename__ = "zone_crops"

    __table_args__ = (
        CheckConstraint(
            "status IN ('planned', 'planted', 'harvested')",
            name="chk_field_crop_status",
        ),
        CheckConstraint(
            "expected_harvest_at IS NULL "
            "OR planted_at IS NULL "
            "OR expected_harvest_at >= planted_at",
            name="chk_field_crop_dates",
        ),
        Index("idx_zone_crops_field_id", "field_id"),
        Index("idx_zone_crops_crop_id", "crop_id"),
        ForeignKeyConstraint(
            ["zone_id", "field_id"],
            ["zones.id", "zones.field_id"],
            ondelete="CASCADE",
            name="fk_zone_crops_zone_field",
        ),
    )

    id: Mapped[int] = mapped_column(
        BigIntType,
        primary_key=True,
        autoincrement=True,
    )

    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )

    zone_id: Mapped[int] = mapped_column(BigIntType, nullable=False, unique=True)

    crop_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("crops.id"),
        nullable=True,
    )

    crop: Mapped["Crop | None"] = relationship(lazy="joined")
    field: Mapped["Field"] = relationship(back_populates="field_crops")
    zone: Mapped["Zone"] = relationship(back_populates="crops", foreign_keys=[zone_id])
    historical_crops: Mapped[list[dict]] = mapped_column(
        JSONType, nullable=False, default=list, server_default=text("'[]'")
    )

    planted_at: Mapped[date | None] = mapped_column(Date)
    expected_harvest_at: Mapped[date | None] = mapped_column(Date)

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="planted",
        server_default=text("'planted'"),
    )

    notes: Mapped[str | None] = mapped_column(Text)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class FieldRecommendation(Base):
    __tablename__ = "field_recommendations"

    __table_args__ = (
        CheckConstraint(
            "severity IN ('info', 'low', 'medium', 'high')",
            name="chk_recommendation_severity",
        ),
        ForeignKeyConstraint(
            ["zone_id", "field_id"],
            ["zones.id", "zones.field_id"],
            ondelete="CASCADE",
            name="fk_recommendations_zone_field",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    field_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )

    zone_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    category: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)

    severity: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="info",
    )

    based_on: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )

    model: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class UsedPasswordResetToken(Base):
    __tablename__ = "used_password_reset_tokens"

    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True,
        autoincrement=True,
    )

    jti: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
        unique=True,
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class GardenTask(Base):
    """A task for one garden, or a short notice (kind "recommendation").

    A notice stays until the gardener marks it as seen. It can also be turned
    into a task, which only changes its kind.
    """

    __tablename__ = "garden_tasks"
    __table_args__ = (
        CheckConstraint("source IN ('ai', 'user')", name="chk_garden_task_source"),
        CheckConstraint(
            "kind IN ('task', 'recommendation')",
            name="chk_garden_task_kind",
        ),
        CheckConstraint(
            "priority IN ('high', 'medium', 'low')",
            name="chk_garden_task_priority",
        ),
        Index("idx_garden_tasks_field_due", "field_id", "due_on"),
        # An AI task or notice is unique per garden, kind, key and day.
        # Manual tasks are free.
        Index(
            "uq_garden_tasks_ai_key_day",
            "field_id",
            "kind",
            "signature",
            "due_on",
            unique=True,
            postgresql_where=text("source = 'ai'"),
            sqlite_where=text("source = 'ai'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigIntType, primary_key=True, autoincrement=True)
    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )
    kind: Mapped[str] = mapped_column(
        String(14), nullable=False, default="task", server_default=text("'task'")
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    details: Mapped[str | None] = mapped_column(Text)
    # English stays in title and details. This holds ca, es and it.
    translations: Mapped[dict | None] = mapped_column(JSONType)
    # True when the AI wrote this from the simulated device of the garden.
    from_simulated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("FALSE")
    )
    due_on: Mapped[date | None] = mapped_column(Date)
    source: Mapped[str] = mapped_column(String(10), nullable=False)
    signature: Mapped[str | None] = mapped_column(String(80))
    priority: Mapped[str] = mapped_column(
        String(10), nullable=False, default="medium", server_default=text("'medium'")
    )
    completion_reason: Mapped[str | None] = mapped_column(Text)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime)
    # Hidden by the gardener. The row stays so the AI does not write it again.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
    )


class PlantDiagnosisRecord(Base):
    """A photo diagnosis of one garden. The photo is not kept, only its description."""

    __tablename__ = "plant_diagnoses"
    __table_args__ = (
        CheckConstraint(
            "water IN ('lack', 'ok', 'excess', 'unknown')",
            name="chk_plant_diagnoses_water",
        ),
        CheckConstraint(
            "light IN ('lack', 'ok', 'excess', 'unknown')",
            name="chk_plant_diagnoses_light",
        ),
        CheckConstraint(
            "harvest IN ('ready', 'not_ready', 'no_fruit', 'unknown')",
            name="chk_plant_diagnoses_harvest",
        ),
        Index("idx_plant_diagnoses_field_created", "field_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigIntType, primary_key=True, autoincrement=True)
    field_id: Mapped[int] = mapped_column(
        BigIntType,
        ForeignKey("fields.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    healthy: Mapped[bool | None] = mapped_column(Boolean)
    confidence: Mapped[float | None] = mapped_column(Float)
    advice: Mapped[str | None] = mapped_column(Text)
    photo_description: Mapped[str | None] = mapped_column(Text)
    water: Mapped[str] = mapped_column(
        String(10), nullable=False, default="unknown", server_default=text("'unknown'")
    )
    light: Mapped[str] = mapped_column(
        String(10), nullable=False, default="unknown", server_default=text("'unknown'")
    )
    harvest: Mapped[str] = mapped_column(
        String(10), nullable=False, default="unknown", server_default=text("'unknown'")
    )
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
    )


class PushToken(Base):
    """The Expo push token of one phone where the user is logged in."""

    __tablename__ = "push_tokens"
    __table_args__ = (Index("idx_push_tokens_user_id", "user_id"),)

    id: Mapped[int] = mapped_column(BigIntType, primary_key=True, autoincrement=True)
    user_id: Mapped[PyUUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    token: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    # Day the tasks of today were sent to this phone.
    tasks_notified_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        server_default=func.current_timestamp(),
    )
