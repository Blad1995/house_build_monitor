from datetime import datetime

from pydantic import BaseModel, Field, field_validator

DEFAULT_TILE_WIDTH_MM = 1200
DEFAULT_TILE_HEIGHT_MM = 200
MIN_TILE_MM = 10
MAX_TILE_MM = 10_000


class FloorCoveringNotFoundError(Exception):
    """The requested floor covering id does not exist."""


class FloorCoveringTooLargeError(Exception):
    """The uploaded file exceeds the configured media size limit."""


class FloorCoveringInvalidTypeError(Exception):
    """The uploaded bytes are not a supported image format."""


class FloorCovering(BaseModel):
    id: int
    name: str = Field(max_length=200)
    original_key: str
    content_type: str
    display_width: int
    display_height: int
    tile_width_mm: int
    tile_height_mm: int
    created_at: datetime


class NewFloorCovering(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    body: bytes
    tile_width_mm: int = Field(
        default=DEFAULT_TILE_WIDTH_MM,
        ge=MIN_TILE_MM,
        le=MAX_TILE_MM,
    )
    tile_height_mm: int = Field(
        default=DEFAULT_TILE_HEIGHT_MM,
        ge=MIN_TILE_MM,
        le=MAX_TILE_MM,
    )

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()


class FloorCoveringUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    tile_width_mm: int | None = Field(default=None, ge=MIN_TILE_MM, le=MAX_TILE_MM)
    tile_height_mm: int | None = Field(default=None, ge=MIN_TILE_MM, le=MAX_TILE_MM)

    @field_validator("name", mode="before")
    @classmethod
    def strip_optional_name(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()
