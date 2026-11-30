"""Keep the photo diagnoses of each garden."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import Field, PlantDiagnosisRecord
from models.diagnosis import PlantDiagnosis, PlantDiagnosisRead


class DiagnosisHistoryService:
    def __init__(self, session: AsyncSession):
        self._db = session

    async def owns_field(self, user_id: UUID, field_id: int) -> bool:
        found = await self._db.scalar(
            select(Field.id).where(Field.id == field_id, Field.user_id == user_id)
        )
        return found is not None

    async def save(self, field_id: int, diagnosis: PlantDiagnosis) -> PlantDiagnosisRead:
        record = PlantDiagnosisRecord(field_id=field_id, **diagnosis.model_dump())
        self._db.add(record)
        await self._db.commit()
        await self._db.refresh(record)
        return _read(record)

    async def list_diagnoses(self, user_id: UUID, field_id: int) -> list[PlantDiagnosisRead] | None:
        if not await self.owns_field(user_id, field_id):
            return None
        records = await self._db.scalars(
            select(PlantDiagnosisRecord)
            .where(PlantDiagnosisRecord.field_id == field_id)
            .order_by(PlantDiagnosisRecord.created_at.desc(), PlantDiagnosisRecord.id.desc())
        )
        return [_read(record) for record in records]


def _read(record: PlantDiagnosisRecord) -> PlantDiagnosisRead:
    return PlantDiagnosisRead.model_validate(record, from_attributes=True)
