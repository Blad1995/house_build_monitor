from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from models import EquipmentItem, EquipmentStatus, Invoice, Room, Supplier
from services.invoices import invoice_paid_status, price_with_vat


class LoginRequest(BaseModel):
    username: str
    password: str


class SessionResponse(BaseModel):
    required: bool
    username: str | None


class EquipmentResponse(BaseModel):
    id: int
    room: Room
    name: str
    website: str | None
    price: Decimal | None
    status: EquipmentStatus
    note: str | None
    item_type: str | None

    @classmethod
    def from_item(cls, item: EquipmentItem) -> EquipmentResponse:
        return cls(
            id=item.id,
            room=item.room,
            name=item.name,
            website=item.website,
            price=item.price,
            status=item.status,
            note=item.note,
            item_type=item.item_type,
        )


class SupplierResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    telephone: str | None
    website: str | None
    bank_account_number: str

    @classmethod
    def from_supplier(cls, supplier: Supplier) -> SupplierResponse:
        return cls(
            id=supplier.id,
            name=supplier.name,
            email=supplier.email,
            telephone=supplier.telephone,
            website=str(supplier.website) if supplier.website is not None else None,
            bank_account_number=supplier.bank_account_number,
        )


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
    supplier: SupplierResponse | None = None
    lines: list[InvoiceLineResponse] = Field(default_factory=list)

    @classmethod
    def from_invoice(cls, invoice: Invoice) -> InvoiceResponse:
        """Copy a domain invoice and add computed gross and paid status."""
        supplier = (
            SupplierResponse.from_supplier(invoice.supplier)
            if invoice.supplier is not None
            else None
        )
        return cls(
            id=invoice.id,
            name=invoice.name,
            category=invoice.category,
            note=invoice.note,
            price_without_vat=invoice.price_without_vat,
            price_with_vat=price_with_vat(
                invoice.price_without_vat,
                invoice.vat_rate_percent,
            ),
            vat_rate_percent=invoice.vat_rate_percent,
            paid_amount=invoice.paid_amount,
            mortgage_can_cover=invoice.mortgage_can_cover,
            payment_date=invoice.payment_date,
            paid_status=invoice_paid_status(invoice),
            supplier=supplier,
            lines=[
                InvoiceLineResponse(
                    id=line.id,
                    invoice_id=line.invoice_id,
                    label=line.label,
                    price_without_vat=line.price_without_vat,
                )
                for line in invoice.lines
            ],
        )
