from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel, Field, field_validator

from models.price import quantize_price


class Room(StrEnum):
    LIVING_ROOM = "Living room"
    OFFICE = "Office"
    KITCHEN = "Kitchen"
    BATHROOMS = "Bathrooms"
    TECHNICAL_ROOM = "Technical room"
    BEDROOM = "Bedroom"
    OTHER = "Other"
    OUTDOOR = "Outdoor"


class EquipmentStatus(StrEnum):
    IDEA = "idea"
    SHORTLIST = "shortlist"
    FAVORITE = "favorite"
    BOUGHT = "bought"
    REJECTED = "rejected"


class EquipmentItem(BaseModel):
    id: int
    room: Room
    name: str = Field(max_length=200)
    website: str | None = Field(default=None, max_length=2048)
    price: Decimal | None = None
    status: EquipmentStatus
    note: str | None = Field(default=None, max_length=2000)
    item_type: str | None = Field(default=None, max_length=100)


class NewEquipmentItem(BaseModel):
    room: Room
    name: str = Field(min_length=1, max_length=200)
    website: str | None = Field(default=None, max_length=2048)
    price: Decimal | None = Field(default=None, ge=0)
    status: EquipmentStatus
    note: str | None = Field(default=None, max_length=2000)
    item_type: str | None = Field(default=None, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> str:
        return str(value).strip()

    @field_validator("website", "note", "item_type", mode="before")
    @classmethod
    def blank_optional_text_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("price", mode="before")
    @classmethod
    def quantize_optional_price(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))


class EquipmentUpdate(BaseModel):
    room: Room | None = None
    name: str | None = Field(default=None, min_length=1, max_length=200)
    website: str | None = Field(default=None, max_length=2048)
    price: Decimal | None = Field(default=None, ge=0)
    status: EquipmentStatus | None = None
    note: str | None = Field(default=None, max_length=2000)
    item_type: str | None = Field(default=None, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def strip_optional_name(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()

    @field_validator("website", "note", "item_type", mode="before")
    @classmethod
    def blank_optional_text_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("price", mode="before")
    @classmethod
    def quantize_optional_price(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))


class EquipmentListFilters(BaseModel):
    rooms: list[Room] = Field(default_factory=list)
    statuses: list[EquipmentStatus] = Field(default_factory=list)
    item_type: str | None = None
