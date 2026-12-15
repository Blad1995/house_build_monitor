from decimal import Decimal

from pydantic import BaseModel, Field, field_validator

from models.price import quantize_price


class BudgetItemLink(BaseModel):
    id: int
    budget_item_id: int
    invoice_id: int
    invoice_line_id: int | None = None
    invoice_name: str = Field(max_length=200)
    line_label: str | None = Field(default=None, max_length=200)
    net: Decimal
    vat_rate_percent: Decimal


class BudgetItem(BaseModel):
    id: int
    name: str = Field(max_length=200)
    category: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    planned_price: Decimal
    links: list[BudgetItemLink] = Field(default_factory=list)


class NewBudgetItem(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    planned_price: Decimal = Field(ge=0)

    @field_validator("name", "category", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> str:
        return str(value).strip()

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("planned_price", mode="before")
    @classmethod
    def quantize_planned_price(cls, value: object) -> Decimal:
        return quantize_price(Decimal(str(value)))


class BudgetItemLinkView(BaseModel):
    id: int
    budget_item_id: int
    invoice_id: int
    invoice_line_id: int | None = None
    invoice_name: str = Field(max_length=200)
    line_label: str | None = Field(default=None, max_length=200)
    net: Decimal
    vat_rate_percent: Decimal
    gross: Decimal


class BudgetItemView(BaseModel):
    id: int
    name: str = Field(max_length=200)
    category: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    planned_price: Decimal
    real_price: Decimal | None = None
    links: list[BudgetItemLinkView] = Field(default_factory=list)


class BudgetItemListView(BaseModel):
    items: list[BudgetItemView] = Field(default_factory=list)
    total_planned: Decimal
    total_real: Decimal


class NewBudgetItemLink(BaseModel):
    invoice_id: int
    invoice_line_id: int | None = None


class BudgetItemUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    planned_price: Decimal | None = Field(default=None, ge=0)

    @field_validator("name", "category", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object | None) -> str | None:
        if value is None:
            return None
        return str(value).strip()

    @field_validator("note", mode="before")
    @classmethod
    def blank_note_to_none(cls, value: object | None) -> str | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return str(value)

    @field_validator("planned_price", mode="before")
    @classmethod
    def quantize_optional_planned_price(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return quantize_price(Decimal(str(value)))
