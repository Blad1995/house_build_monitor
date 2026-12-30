from __future__ import annotations

import math
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

PLAN_UNIT = "mm"
MIN_LINE_LENGTH_MM = 1
MIN_SOCKET_HEIGHT_MM = 0
MAX_SOCKET_HEIGHT_MM = 3000

KNOWN_FLOOR_IDS: tuple[str, ...] = ("ground", "upper")
DEFAULT_VERSION_ID = "default"

# Keep in sync with CATALOG_ITEMS kinds in frontend/src/lib/plan-catalog.ts.
PLAN_CATALOG_KINDS: frozenset[str] = frozenset(
    {
        "chair",
        "table",
        "office-chair",
        "bookshelf",
        "couch",
        "couch-loveseat",
        "couch-corner",
        "coffee-table",
        "tv-stand",
        "tv-on-stand",
        "tv-wall",
        "plant",
        "cupboard",
        "cupboard-overhead",
        "cupboard-tall",
        "stove-induction",
        "fridge",
        "fridge-60",
        "fridge-90",
        "dishwasher",
        "oven",
        "microwave",
        "bed",
        "bed-double",
        "bed-child",
        "bunk-bed",
        "night-stand",
        "wardrobe",
        "table-child",
        "chair-child",
        "desk-child",
        "toy-chest",
        "stairs-u",
        "toilet",
        "sink",
        "shower",
        "bathtub",
        "door-opening",
        "door-sliding",
        "window-opening",
        "window-sliding",
        "socket-single",
        "socket-double",
        "socket-ethernet",
        "switch-light",
        "light-wall",
        "light-ceiling",
    }
)


class UnknownFloorIdError(Exception):
    """The requested floor id is not in the house catalog."""


class PlanValidationError(Exception):
    """The plan drawing payload failed domain validation."""


class PlanFloorIdMismatchError(Exception):
    """Path floor_id does not match the payload floor_id."""


class PlanLine(BaseModel):
    id: str = Field(min_length=1)
    x1: float
    y1: float
    x2: float
    y2: float
    thickness_mm: float = Field(gt=0)
    locked: bool | None = None

    @model_validator(mode="after")
    def validate_length(self) -> PlanLine:
        length = math.hypot(self.x2 - self.x1, self.y2 - self.y1)
        if length < MIN_LINE_LENGTH_MM:
            msg = f"line {self.id} is shorter than {MIN_LINE_LENGTH_MM} mm"
            raise ValueError(msg)
        return self


class PlanRoom(BaseModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1, max_length=100)
    seed_x: float
    seed_y: float
    covering_id: int | None = Field(default=None, ge=1)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()


class PlanObject(BaseModel):
    id: str = Field(min_length=1)
    kind: str = Field(min_length=1)
    x: float
    y: float
    width_mm: float = Field(gt=0)
    depth_mm: float = Field(gt=0)
    rotation_deg: float
    facing: Literal[1, -1]
    hand: Literal["left", "right"]
    locked: bool | None = None
    height_mm: float | None = None

    @field_validator("kind")
    @classmethod
    def kind_in_catalog(cls, value: str) -> str:
        if value not in PLAN_CATALOG_KINDS:
            msg = f"unknown catalog kind: {value}"
            raise ValueError(msg)
        return value

    @field_validator("height_mm")
    @classmethod
    def height_in_range(cls, value: float | None) -> float | None:
        if value is None:
            return None
        if value < MIN_SOCKET_HEIGHT_MM or value > MAX_SOCKET_HEIGHT_MM:
            msg = f"height_mm must be between {MIN_SOCKET_HEIGHT_MM} and {MAX_SOCKET_HEIGHT_MM}"
            raise ValueError(msg)
        return value


class PlanFloorSnapshot(BaseModel):
    unit: Literal["mm"]
    grid_mm: int = Field(gt=0)
    lines: list[PlanLine]
    objects: list[PlanObject]
    rooms: list[PlanRoom] = Field(default_factory=list)


class PlanFloorDocumentEnvelope(BaseModel):
    schema_version: int = 1
    floor_id: str
    active_version_id: str = DEFAULT_VERSION_ID
    versions: dict[str, PlanFloorSnapshot]

    @model_validator(mode="after")
    def validate_floor_and_active(self) -> PlanFloorDocumentEnvelope:
        if self.floor_id not in KNOWN_FLOOR_IDS:
            msg = f"unknown floor_id: {self.floor_id}"
            raise ValueError(msg)
        if self.active_version_id not in self.versions:
            msg = "active_version_id missing from versions"
            raise ValueError(msg)
        return self


class SavePlanDrawing(BaseModel):
    floor_id: str
    unit: Literal["mm"]
    grid_mm: int = Field(gt=0)
    lines: list[PlanLine]
    objects: list[PlanObject]
    rooms: list[PlanRoom] = Field(default_factory=list)

    def to_snapshot(self) -> PlanFloorSnapshot:
        return PlanFloorSnapshot(
            unit=self.unit,
            grid_mm=self.grid_mm,
            lines=self.lines,
            objects=self.objects,
            rooms=self.rooms,
        )


class PlanDrawing(BaseModel):
    floor_id: str
    unit: Literal["mm"]
    grid_mm: int
    lines: list[PlanLine]
    objects: list[PlanObject]
    rooms: list[PlanRoom] = Field(default_factory=list)
    updated_at: datetime

    @classmethod
    def from_row(
        cls,
        floor_id: str,
        snapshot: PlanFloorSnapshot,
        updated_at: datetime,
    ) -> PlanDrawing:
        return cls(
            floor_id=floor_id,
            unit=snapshot.unit,
            grid_mm=snapshot.grid_mm,
            lines=snapshot.lines,
            objects=snapshot.objects,
            rooms=snapshot.rooms,
            updated_at=updated_at,
        )


class PlanSlotView(BaseModel):
    floor_id: str
    drawing: PlanDrawing | None
    updated_at: datetime | None


class StoredFloorPlan(BaseModel):
    """One persisted floor row including the versioned document envelope."""

    floor_id: str
    envelope: PlanFloorDocumentEnvelope
    updated_at: datetime
