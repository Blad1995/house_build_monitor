from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field, field_validator


class MediaKind(StrEnum):
    PHOTO = "photo"


class Photo(BaseModel):
    id: int
    kind: MediaKind
    name: str = Field(max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    place: str | None = Field(default=None, max_length=100)
    phase_id: int | None = None
    trade_id: int | None = None
    phase_name: str | None = Field(default=None, max_length=200)
    trade_name: str | None = Field(default=None, max_length=200)
    original_key: str
    display_key: str
    content_type: str
    display_width: int = Field(gt=0)
    display_height: int = Field(gt=0)
    created_at: datetime


class NewPhoto(BaseModel):
    kind: MediaKind = MediaKind.PHOTO
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    place: str | None = Field(default=None, max_length=100)
    phase_id: int | None = None
    trade_id: int | None = None
    content_type: str = Field(min_length=1)
    body: bytes

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()

    @field_validator("description", "place", mode="before")
    @classmethod
    def blank_optional_text_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)


class PhotoUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    place: str | None = Field(default=None, max_length=100)
    phase_id: int | None = None
    trade_id: int | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()

    @field_validator("description", "place", mode="before")
    @classmethod
    def blank_optional_text_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)


class PhotoListFilters(BaseModel):
    phase_ids: list[int] = Field(default_factory=list)
    trade_ids: list[int] = Field(default_factory=list)
    place: str | None = None
    include_unassigned_phase: bool = False
    include_unassigned_trade: bool = False
    query: str | None = None
