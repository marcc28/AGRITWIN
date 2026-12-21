"""Read and normalize the public FAO Crop Calendar crop list."""

import asyncio
import csv
import time
import unicodedata
from dataclasses import dataclass, replace
from pathlib import Path

import httpx

FAO_CROPS_URL = "https://api-cropcalendar.apps.fao.org/api/v1/crops"
CACHE_SECONDS = 24 * 60 * 60


@dataclass(frozen=True)
class FaoCrop:
    fao_id: str
    name: str
    scientific_name: str | None
    category: str | None
    aliases: tuple[str, ...]
    english_name: str | None = None
    localized_names: tuple[tuple[str, str], ...] = ()


def bundled_crops() -> list[FaoCrop]:
    """FAO open-data snapshot, used when the live catalogue is unavailable."""
    path = Path(__file__).resolve().parents[1] / "data" / "fao_crop_calendar.csv"
    with path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    crops = []
    for row in rows:
        names = {lang: row[lang].strip() for lang in ("en", "es", "ca", "it") if row[lang].strip()}
        crops.append(
            FaoCrop(
                row["fao_id"],
                names.get("es", names["en"]),
                None,
                None,
                tuple(names.values()),
                names["en"],
                tuple(names.items()),
            )
        )
    return crops


def normalize_query(value: str) -> str:
    folded = unicodedata.normalize("NFKD", value.casefold())
    return " ".join("".join(c for c in folded if not unicodedata.combining(c)).split())


def parse_fao_crops(payload: object) -> list[FaoCrop]:
    if not isinstance(payload, list):
        raise ValueError("FAO returned an invalid crop list")
    grouped: dict[str, dict] = {}
    for item in payload:
        if not isinstance(item, dict):
            continue
        fao_id = str(item.get("id") or "").strip()
        name = str(item.get("name") or "").strip()
        if not fao_id or not name:
            continue
        entry = grouped.setdefault(
            fao_id,
            {
                "name": name,
                "scientific_name": str(item.get("crop_scientific_name") or "").strip() or None,
                "category": str(item.get("crop_family") or "").strip() or None,
                "aliases": set(),
            },
        )
        entry["aliases"].add(name)
    return [
        FaoCrop(
            fao_id=key,
            name=value["name"],
            scientific_name=value["scientific_name"],
            category=value["category"],
            aliases=tuple(sorted(value["aliases"])),
        )
        for key, value in sorted(grouped.items())
    ]


class FaoCropCatalog:
    def __init__(self):
        self._crops: list[FaoCrop] = []
        self._expires_at = 0.0
        self._lock = asyncio.Lock()

    async def all(self) -> list[FaoCrop]:
        if self._crops and time.monotonic() < self._expires_at:
            return self._crops
        async with self._lock:
            if self._crops and time.monotonic() < self._expires_at:
                return self._crops
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    response = await client.get(FAO_CROPS_URL, params={"language": "es"})
                    response.raise_for_status()
                    crops = parse_fao_crops(response.json())
                    try:
                        english_response = await client.get(
                            FAO_CROPS_URL, params={"language": "en"}
                        )
                        english_response.raise_for_status()
                        english = {
                            crop.fao_id: crop for crop in parse_fao_crops(english_response.json())
                        }
                        crops = [
                            replace(
                                crop,
                                english_name=english[crop.fao_id].name,
                                aliases=tuple(
                                    sorted(set(crop.aliases) | set(english[crop.fao_id].aliases))
                                ),
                            )
                            if crop.fao_id in english
                            else crop
                            for crop in crops
                        ]
                    except (httpx.HTTPError, ValueError):
                        # Spanish names remain usable if the optional English request fails.
                        pass
                if not crops:
                    raise ValueError("FAO returned an empty crop list")
                snapshot = {crop.fao_id.zfill(4): crop for crop in bundled_crops()}
                crops = [
                    replace(
                        crop,
                        localized_names=snapshot[crop.fao_id.zfill(4)].localized_names,
                        aliases=tuple(
                            sorted(set(crop.aliases) | set(snapshot[crop.fao_id.zfill(4)].aliases))
                        ),
                    )
                    if crop.fao_id.zfill(4) in snapshot
                    else crop
                    for crop in crops
                ]
                self._crops = crops
                self._expires_at = time.monotonic() + CACHE_SECONDS
            except (httpx.HTTPError, ValueError):
                if not self._crops:
                    self._crops = bundled_crops()
                    # Retry the live service after a short outage interval.
                self._expires_at = time.monotonic() + 300
            return self._crops

    async def search(
        self,
        query: str,
        limit: int = 20,
        offset: int = 0,
    ) -> list[FaoCrop]:
        needle = normalize_query(query)

        if not needle:
            return (await self.all())[offset : offset + limit]
        if len(needle) < 2:
            return []

        crops = await self.all()

        matches = [
            crop
            for crop in crops
            if any(needle in normalize_query(name) for name in (*crop.aliases, crop.name or ""))
        ]

        matches.sort(
            key=lambda crop: (
                not any(normalize_query(name).startswith(needle) for name in crop.aliases),
                normalize_query(crop.name),
            )
        )

        return matches[offset : offset + limit]

    async def get(self, fao_id: str) -> FaoCrop | None:
        return next((crop for crop in await self.all() if crop.fao_id == fao_id), None)


fao_crop_catalog = FaoCropCatalog()
