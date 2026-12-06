from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field


class InvoiceLine(BaseModel):
    id: int
    invoice_id: int
    label: str = Field(max_length=200)
    price_without_vat: Decimal


class Invoice(BaseModel):
    id: int
    category: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    price_without_vat: Decimal
    vat_rate_percent: Decimal
    paid_amount: Decimal
    mortgage_can_cover: bool = False
    payment_date: date | None = None
    lines: list[InvoiceLine] = Field(default_factory=list)
