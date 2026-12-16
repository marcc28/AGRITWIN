"""Persist field zones and their current and historical FAO crops."""

from collections import defaultdict

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.schema import Crop, FieldCrop, Zone
from services.fao_crop_catalog import FaoCrop, fao_crop_catalog, normalize_query

WHOLE_FIELD = "Whole field"


async def resolve_fao_crop(session: AsyncSession, fao_id: str | None, name: str) -> Crop:
    catalog = await fao_crop_catalog.all()
    entry: FaoCrop | None = next((crop for crop in catalog if crop.fao_id == fao_id), None)
    if entry is None and not fao_id:
        exact = [
            crop
            for crop in catalog
            if normalize_query(name) in {normalize_query(alias) for alias in crop.aliases}
        ]
        entry = exact[0] if len(exact) == 1 else None
    if entry is None or (
        not fao_id
        and name
        and normalize_query(name) not in {normalize_query(alias) for alias in entry.aliases}
    ):
        raise ValueError("Select a crop from the FAO suggestions")
    result = await session.execute(select(Crop).where(Crop.fao_id == entry.fao_id))
    existing = result.scalar_one_or_none()
    if existing is not None:
        return existing
    result = await session.execute(select(Crop).where(Crop.name == entry.name))
    existing = result.scalar_one_or_none()
    if existing is not None and existing.fao_id is None:
        existing.fao_id = entry.fao_id
        existing.aliases = list(entry.aliases)
        return existing
    label = entry.name if existing is None else f"{entry.name} (FAO {entry.fao_id})"
    crop = Crop(
        name=label[:100],
        fao_id=entry.fao_id,
        aliases=list(entry.aliases),
        scientific_name=entry.scientific_name[:150] if entry.scientific_name else None,
        category=entry.category[:100] if entry.category else None,
    )
    session.add(crop)
    await session.flush()
    return crop


async def read_field_zones(session: AsyncSession, field_id: int) -> tuple[list[dict], list[dict]]:
    result = await session.execute(
        select(Zone, FieldCrop, Crop)
        .outerjoin(FieldCrop, FieldCrop.zone_id == Zone.id)
        .outerjoin(Crop, Crop.id == FieldCrop.crop_id)
        .where(Zone.field_id == field_id)
        .order_by(Zone.id)
    )
    sections = []
    history = []
    for zone, assignment, crop in result.all():
        if zone.is_virtual:
            continue
        sections.append({"id": zone.id, "name": zone.name, "points": zone.points})
        if assignment is None:
            continue
        if crop is not None:
            history.append(
                {
                    "crop": crop.name,
                    "fao_id": crop.fao_id,
                    "period": "current",
                    "section": zone.name,
                }
            )
        for item in assignment.historical_crops or []:
            history.append(
                {
                    "crop": item.get("crop_name", ""),
                    "fao_id": item.get("fao_id"),
                    "period": item.get("period", "last-year"),
                    "section": zone.name,
                }
            )
    return sections, history


async def save_field_zones(
    session: AsyncSession,
    field_id: int,
    sections: list[dict],
    boundary: list[dict] | None,
    planting_history: list[dict] | None,
) -> None:
    result = await session.execute(select(Zone).where(Zone.field_id == field_id))
    existing = result.scalars().all()
    by_id = {zone.id: zone for zone in existing if not zone.is_virtual}
    by_name = {zone.name: zone for zone in existing if not zone.is_virtual}
    kept: list[Zone] = []
    previous_names: dict[int, str] = {}
    for section in sections:
        zone = by_id.get(section.get("id")) or by_name.get(section["name"])
        if zone is None:
            zone = Zone(field_id=field_id, name=section["name"], points=section["points"])
            session.add(zone)
        else:
            previous_names[zone.id] = zone.name
            zone.name = section["name"]
            zone.points = section["points"]
        kept.append(zone)
    await session.flush()
    for zone in existing:
        if not zone.is_virtual and zone not in kept:
            await session.execute(delete(FieldCrop).where(FieldCrop.zone_id == zone.id))
            await session.delete(zone)
    if kept:
        for zone in existing:
            if zone.is_virtual and zone.name == WHOLE_FIELD:
                result = await session.execute(
                    select(FieldCrop.id).where(FieldCrop.zone_id == zone.id)
                )
                if result.scalar_one_or_none() is None:
                    await session.delete(zone)
    if not kept:
        virtual = next(
            (zone for zone in existing if zone.is_virtual and zone.name == WHOLE_FIELD), None
        )
        if virtual is None:
            virtual = Zone(
                field_id=field_id, name=WHOLE_FIELD, points=boundary or [], is_virtual=True
            )
            session.add(virtual)
            await session.flush()
        elif boundary is not None:
            virtual.points = boundary
        kept.append(virtual)
    if planting_history is None:
        return
    records: dict[int, list[dict]] = defaultdict(list)
    for record in planting_history:
        targets = [
            zone
            for zone in kept
            if record.get("section")
            in (
                None,
                zone.name,
                previous_names.get(zone.id),
            )
        ]
        if not targets:
            raise ValueError("Planting history references an unknown zone")
        for zone in targets:
            records[zone.id].append(record)
    result = await session.execute(
        select(FieldCrop).where(FieldCrop.zone_id.in_([z.id for z in kept]))
    )
    assignments = {item.zone_id: item for item in result.scalars().all()}
    for zone in kept:
        entries = records.get(zone.id, [])
        assignment = assignments.get(zone.id)
        if not entries:
            if assignment is not None:
                await session.delete(assignment)
            continue
        current = [entry for entry in entries if entry["period"] == "current"]
        if len(current) > 1:
            raise ValueError("A zone can have only one current crop")
        legacy = (
            {
                (item.get("crop_name"), item.get("period")): item
                for item in (assignment.historical_crops or [])
                if item.get("source") == "legacy"
            }
            if assignment is not None
            else {}
        )
        resolved = []
        for entry in entries:
            old = legacy.get((entry["crop"], entry["period"])) if not entry.get("fao_id") else None
            resolved.append(
                (
                    entry,
                    old
                    if old is not None
                    else await resolve_fao_crop(session, entry.get("fao_id"), entry["crop"]),
                )
            )
        if assignment is None:
            assignment = FieldCrop(field_id=field_id, zone_id=zone.id)
            session.add(assignment)
        assignment.crop_id = next(
            (
                crop.id
                for entry, crop in resolved
                if entry["period"] == "current" and isinstance(crop, Crop)
            ),
            None,
        )
        assignment.historical_crops = [
            crop
            if isinstance(crop, dict)
            else {
                "crop_id": crop.id,
                "fao_id": crop.fao_id,
                "crop_name": crop.name,
                "period": entry["period"],
            }
            for entry, crop in resolved
            if entry["period"] != "current" or isinstance(crop, dict)
        ]
