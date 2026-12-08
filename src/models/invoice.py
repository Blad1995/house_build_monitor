from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from models.supplier import Supplier


def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _quantize_rate(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _lines_net_sum(lines: list[NewInvoiceLine]) -> Decimal:
    return _quantize_money(sum((line.price_without_vat for line in lines), Decimal(0)))


class InvoiceLine(BaseModel):
    id: int
    invoice_id: int
    label: str = Field(max_length=200)
    price_without_vat: Decimal


class Invoice(BaseModel):
    id: int
    name: str = Field(max_length=200)
    category: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    price_without_vat: Decimal
    vat_rate_percent: Decimal
    paid_amount: Decimal
    mortgage_can_cover: bool = False
    payment_date: date | None = None
    supplier: Supplier | None = None
    lines: list[InvoiceLine] = Field(default_factory=list)


class NewInvoiceLine(BaseModel):
    label: str = Field(min_length=1, max_length=200)
    price_without_vat: Decimal = Field(ge=0)

    @field_validator("price_without_vat", mode="before")
    @classmethod
    def quantize_price(cls, value: object) -> Decimal:
        return _quantize_money(Decimal(str(value)))


class NewInvoice(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    vat_rate_percent: Decimal = Field(ge=0)
    paid_amount: Decimal = Field(default=Decimal(0), ge=0)
    mortgage_can_cover: bool = False
    payment_date: date | None = None
    supplier_id: int | None = None
    lines: list[NewInvoiceLine] = Field(default_factory=list)
    price_without_vat: Decimal | None = Field(default=None, ge=0)

    @field_validator("vat_rate_percent", "paid_amount", mode="before")
    @classmethod
    def quantize_header_money(cls, value: object) -> Decimal:
        return _quantize_money(Decimal(str(value)))

    @field_validator("price_without_vat", mode="before")
    @classmethod
    def quantize_optional_net(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return _quantize_money(Decimal(str(value)))

    @model_validator(mode="after")
    def require_or_match_net(self) -> NewInvoice:
        if not self.lines:
            if self.price_without_vat is None:
                msg = "price_without_vat is required when the invoice has no lines"
                raise ValueError(msg)
            return self
        line_sum = _lines_net_sum(self.lines)
        if self.price_without_vat is not None and self.price_without_vat != line_sum:
            msg = f"price_without_vat must equal the sum of line prices ({line_sum})"
            raise ValueError(msg)
        return self


class InvoiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    price_without_vat: Decimal | None = Field(default=None, ge=0)
    vat_rate_percent: Decimal | None = Field(default=None, ge=0)
    paid_amount: Decimal | None = Field(default=None, ge=0)
    mortgage_can_cover: bool | None = None
    payment_date: date | None = None
    supplier_id: int | None = None

    @field_validator("price_without_vat", "vat_rate_percent", "paid_amount", mode="before")
    @classmethod
    def quantize_optional_money(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return _quantize_money(Decimal(str(value)))


class InvoiceLineUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=200)
    price_without_vat: Decimal | None = Field(default=None, ge=0)

    @field_validator("price_without_vat", mode="before")
    @classmethod
    def quantize_optional_price(cls, value: object | None) -> Decimal | None:
        if value is None:
            return None
        return _quantize_money(Decimal(str(value)))


class InvoiceListFilters(BaseModel):
    name: str | None = None
    categories: list[str] = Field(default_factory=list)
    mortgage_can_cover: bool | None = None
    paid_statuses: list[Literal["unpaid", "partial", "paid"]] = Field(default_factory=list)
    payment_date_from: date | None = None
    payment_date_to: date | None = None
    supplier_id: int | None = None
