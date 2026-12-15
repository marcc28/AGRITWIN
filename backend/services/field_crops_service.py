from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from db.schema import Crop, Field, FieldCrop, FieldRecommendation, Zone


class FieldCropService:
    def __init__(self, session: AsyncSession):
        self._db = session

    async def _invalidate_recommendations(self, field_id: int, zone_id: int) -> None:
        """Drop recommendations whose context includes this zone's crop."""
        await self._db.execute(
            delete(FieldRecommendation).where(
                FieldRecommendation.field_id == field_id,
                or_(
                    FieldRecommendation.zone_id.is_(None),
                    FieldRecommendation.zone_id == zone_id,
                ),
            )
        )

    async def field_belongs_to_user(
        self,
        field_id: int,
        user_id,
    ) -> bool:
        result = await self._db.execute(
            select(Field.id).where(
                Field.id == field_id,
                Field.user_id == user_id,
            )
        )
        return result.scalar_one_or_none() is not None

    async def list_field_crops(
        self,
        user_id,
        offset: int = 0,
        limit: int = 10,
        field_id: int | None = None,
        crop_id: int | None = None,
        status: str | None = None,
        name: str | None = None,
    ) -> list[FieldCrop]:
        query = (
            select(FieldCrop)
            .options(
                selectinload(FieldCrop.field),
                selectinload(FieldCrop.crop),
                selectinload(FieldCrop.zone),
            )
            .join(Field, FieldCrop.field_id == Field.id)
            .join(Crop, FieldCrop.crop_id == Crop.id)
            .where(Field.user_id == user_id)
            .where(FieldCrop.crop_id.is_not(None))
        )
        if field_id is not None:
            query = query.where(FieldCrop.field_id == field_id)
        if crop_id is not None:
            query = query.where(FieldCrop.crop_id == crop_id)
        if status is not None:
            query = query.where(FieldCrop.status == status)
        if name is not None:
            query = query.where(Crop.name.ilike(f"%{name.strip()}%"))
        query = (
            query
            .order_by(FieldCrop.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await self._db.execute(query)
        return list(result.scalars().all())

    async def count_field_crops(
        self,
        user_id,
        field_id: int | None = None,
    ) -> int:
        query = (
            select(func.count(FieldCrop.id))
            .join(Field, FieldCrop.field_id == Field.id)
            .where(Field.user_id == user_id)
            .where(FieldCrop.crop_id.is_not(None))
        )

        if field_id is not None:
            query = query.where(FieldCrop.field_id == field_id)

        result = await self._db.execute(query)
        return result.scalar_one()

    async def get_field_crop_by_id(
        self,
        field_crop_id: int,
        user_id,
    ) -> FieldCrop | None:
        result = await self._db.execute(
            select(FieldCrop)
            .options(
                selectinload(FieldCrop.field),
                selectinload(FieldCrop.crop),
                selectinload(FieldCrop.zone),
            )
            .join(Field, FieldCrop.field_id == Field.id)
            .where(
                FieldCrop.id == field_crop_id,
                Field.user_id == user_id,
            )
        )

        return result.scalar_one_or_none()

    async def create_field_crop(
        self,
        user_id,
        field_id: int,
        crop_id: int,
        zone_id: int | None = None,
        planted_at=None,
        expected_harvest_at=None,
        status: str = "planted",
        notes: str | None = None,
    ) -> FieldCrop:

        field_result = await self._db.execute(
            select(Field).where(
                Field.id == field_id,
                Field.user_id == user_id,
            )
        )
        field = field_result.scalar_one_or_none()

        if field is None:
            raise ValueError("Field not found")

        zones_result = await self._db.execute(
            select(Zone).where(Zone.field_id == field_id).order_by(Zone.id)
        )
        zones = list(zones_result.scalars().all())
        if not zones and zone_id is None:
            zone = Zone(
                field_id=field_id,
                name="Whole field",
                points=field.boundary or [],
                is_virtual=True,
            )
            self._db.add(zone)
            await self._db.flush()
            zones = [zone]
        zone = next((item for item in zones if item.id == zone_id), None) if zone_id else None
        if zone is None and zone_id is None and len(zones) == 1:
            zone = zones[0]
        if zone is None:
            raise ValueError("Select one of this field's zones")

        result = await self._db.execute(select(Crop).where(Crop.id == crop_id))
        crop = result.scalar_one_or_none()

        if crop is None or crop.fao_id is None:
            raise ValueError("Crop not found")

        existing_result = await self._db.execute(
            select(FieldCrop).where(FieldCrop.zone_id == zone.id)
        )
        existing = existing_result.scalar_one_or_none()
        if existing is not None and existing.crop_id is not None:
            raise ValueError("This zone already has a current crop")

        field_crop = existing or FieldCrop(
            field_id=field_id,
            zone_id=zone.id,
            zone=zone,
            historical_crops=[],
        )
        field_crop.crop_id = crop_id
        field_crop.crop = crop
        field_crop.field = field
        field_crop.planted_at = planted_at
        field_crop.expected_harvest_at = expected_harvest_at
        field_crop.status = status
        field_crop.notes = notes

        self._db.add(field_crop)

        try:
            await self._invalidate_recommendations(field_id, zone.id)
            await self._db.commit()
            result = await self._db.execute(
                select(FieldCrop)
                .options(
                    selectinload(FieldCrop.field),
                    selectinload(FieldCrop.crop),
                    selectinload(FieldCrop.zone),
                )
                .where(FieldCrop.id == field_crop.id)
            )
            return result.scalar_one()
        except IntegrityError:
            await self._db.rollback()
            raise ValueError("Invalid field crop data")

    async def update_field_crop(
        self,
        field_crop_id: int,
        user_id,
        data: dict,
    ) -> FieldCrop | None:

        field_crop = await self.get_field_crop_by_id(
            field_crop_id,
            user_id,
        )

        if field_crop is None:
            return None

        previous_crop_id = field_crop.crop_id

        if "field_id" in data:
            if data["field_id"] != field_crop.field_id:
                raise ValueError("Moving a crop to another field is not supported")

        if "zone_id" in data and data["zone_id"] != field_crop.zone_id:
            raise ValueError("Moving a crop to another zone is not supported")

        if "crop_id" in data:
            result = await self._db.execute(select(Crop).where(Crop.id == data["crop_id"]))
            crop = result.scalar_one_or_none()
            if crop is None or crop.fao_id is None:
                raise ValueError("Crop not found")
            field_crop.crop = crop

        for key, value in data.items():
            setattr(field_crop, key, value)

        try:
            if "crop_id" in data and data["crop_id"] != previous_crop_id:
                await self._invalidate_recommendations(
                    field_crop.field_id,
                    field_crop.zone_id,
                )
            await self._db.commit()
            await self._db.refresh(field_crop)
        except IntegrityError:
            await self._db.rollback()
            raise ValueError("Invalid field crop data")

        return field_crop

    async def delete_field_crop(
        self,
        field_crop_id: int,
        user_id,
    ) -> bool:
        field_crop = await self.get_field_crop_by_id(
            field_crop_id,
            user_id,
        )

        if field_crop is None:
            return False

        if field_crop.historical_crops:
            field_crop.crop_id = None
            field_crop.crop = None
        else:
            await self._db.delete(field_crop)

        try:
            await self._invalidate_recommendations(
                field_crop.field_id,
                field_crop.zone_id,
            )
            await self._db.commit()
        except IntegrityError as err:
            await self._db.rollback()
            raise ValueError("Cannot delete field crop") from err
        return True
