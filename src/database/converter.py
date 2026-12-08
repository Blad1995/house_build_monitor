from sqlalchemy import inspect as sa_inspect
from sqlalchemy.orm.exc import DetachedInstanceError

from database import models as db
from models import Invoice, InvoiceLine, Supplier


def supplier_to_domain(row: db.Supplier) -> Supplier:
    return Supplier(
        id=row.id,
        name=row.name,
        email=row.email,
        telephone=row.telephone,
        website=row.website,
        bank_account_number=row.bank_account_number,
    )


def invoice_line_to_domain(row: db.InvoiceLine) -> InvoiceLine:
    return InvoiceLine(
        id=row.id,
        invoice_id=row.invoice_id,
        label=row.label,
        price_without_vat=row.price_without_vat,
    )


def _invoice_supplier_to_domain(row: db.Invoice) -> Supplier | None:
    if row.supplier_id is None:
        return None
    try:
        state = sa_inspect(row)
        if "supplier" not in state.unloaded:
            if row.supplier is not None:
                return supplier_to_domain(row.supplier)
    except DetachedInstanceError:
        pass
    return None


def invoice_to_domain(row: db.Invoice) -> Invoice:
    return Invoice(
        id=row.id,
        name=row.name,
        category=row.category,
        note=row.note,
        price_without_vat=row.price_without_vat,
        vat_rate_percent=row.vat_rate_percent,
        paid_amount=row.paid_amount,
        mortgage_can_cover=row.mortgage_can_cover,
        payment_date=row.payment_date,
        supplier=_invoice_supplier_to_domain(row),
        lines=[invoice_line_to_domain(line) for line in row.lines],
    )
