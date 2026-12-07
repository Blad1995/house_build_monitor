from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from models import Invoice
from services.invoices import invoice_paid_status, price_with_vat


class InvoiceLineResponse(BaseModel):
    id: int
    invoice_id: int
    label: str
    price_without_vat: Decimal


class InvoiceResponse(BaseModel):
    id: int
    name: str
    category: str
    note: str | None
    price_without_vat: Decimal
    price_with_vat: Decimal
    vat_rate_percent: Decimal
    paid_amount: Decimal
    mortgage_can_cover: bool
    payment_date: date | None
    paid_status: Literal["unpaid", "partial", "paid"]
    lines: list[InvoiceLineResponse] = Field(default_factory=list)

    @classmethod
    def from_invoice(cls, invoice: Invoice) -> InvoiceResponse:
        """Copy a domain invoice and add computed gross and paid status."""
        gross = price_with_vat(invoice.price_without_vat, invoice.vat_rate_percent)
        payload = invoice.model_dump()
        payload["price_with_vat"] = gross
        payload["paid_status"] = invoice_paid_status(invoice)
        return cls.model_validate(payload)
