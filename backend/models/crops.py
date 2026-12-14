from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

# -------------------------
# CROPS
# -------------------------


class CropCreate(BaseModel):
    fao_id: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=1, max_length=100)


class CropUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    scientific_name: str | None = Field(None, max_length=150)
    category: str | None = Field(None, max_length=100)


class CropRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    scientific_name: str | None
    category: str | None
    fao_id: str | None = None
    created_at: datetime


class FaoCropSuggestion(BaseModel):
    fao_id: str
    name: str
    scientific_name: str | None

