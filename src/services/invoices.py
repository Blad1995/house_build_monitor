from __future__ import annotations

from decimal import Decimal
from typing import Literal

from loguru import logger
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import invoice_to_domain
from models import (
    Invoice,
    InvoiceLineUpdate,
    InvoiceListFilters,
    InvoiceUpdate,
    NewInvoice,
    NewInvoiceLine,
)
from models.price import quantize_price
from services.suppliers import require_supplier_id


class InvoiceNotFoundError(Exception):
    """The requested expense invoice id does not exist in the database."""


class InvoiceLineNotFoundError(Exception):
    """The requested invoice line id does not exist in the database."""


class InvoiceNetDerivedError(Exception):
    """Caller set invoice net while line items still define the total."""


class InvoiceBudgetHeaderLinkedError(Exception):
    """A whole-invoice budget link exists, so the first line cannot be added."""


def invoice_paid_status(invoice: Invoice) -> Literal["unpaid", "partial", "paid"]:
    gross = price_with_vat(invoice.price_without_vat, invoice.vat_rate_percent)
    if invoice.paid_amount >= gross:
        return "paid"
    if invoice.paid_amount == 0:
        return "unpaid"
    return "partial"


def price_with_vat(price_without_vat: Decimal, vat_rate_percent: Decimal) -> Decimal:
    """Compute gross price from net price and VAT rate for display or reports.

    The database stores net and rate only. Amounts round half up to two decimal places.

    Parameters
    ----------
    price_without_vat
        Invoice net in CZK.
    vat_rate_percent
        VAT rate as a percent, for example 21.

    Returns
    -------
    Decimal
        Gross price in CZK.

    """
    gross = price_without_vat * (1 + vat_rate_percent / Decimal(100))
    return quantize_price(gross)


def _sync_net(invoice: db.Invoice) -> None:
    """Set invoice net from line nets when at least one line exists.

    When the invoice has no lines, the stored net is left unchanged. That keeps the
    total after the last line is removed.

    """
    if invoice.lines:
        total = sum((line.price_without_vat for line in invoice.lines), Decimal(0))
        invoice.price_without_vat = quantize_price(total)


def _invoice_query(invoice_id: int):
    """Build a select for one invoice row with lines loaded."""
    return (
        select(db.Invoice)
        .where(db.Invoice.id == invoice_id)
        .options(
            selectinload(db.Invoice.lines),
            selectinload(db.Invoice.supplier),
        )
    )


async def _get_invoice_row(session: AsyncSession, invoice_id: int) -> db.Invoice:
    """Load one invoice row or raise when the id is missing."""
    row = (await session.scalars(_invoice_query(invoice_id))).unique().first()
    if row is None:
        raise InvoiceNotFoundError(f"invoice {invoice_id} not found")
    return row


async def list_invoices(
    session: AsyncSession,
    filters: InvoiceListFilters | None = None,
) -> list[Invoice]:
    """Return expense invoices ordered by id, optionally filtered.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    filters
        Optional list filters. Omitted or empty fields do not restrict results.

    Returns
    -------
    list[Invoice]
        Domain invoices with line items loaded.

    """
    if filters is None:
        filters = InvoiceListFilters()

    stmt = (
        select(db.Invoice)
        .options(
            selectinload(db.Invoice.lines),
            selectinload(db.Invoice.supplier),
        )
        .order_by(db.Invoice.id)
    )

    name = (filters.name or "").strip()
    if name:
        stmt = stmt.where(func.lower(db.Invoice.name).contains(name.lower()))

    if filters.categories:
        stmt = stmt.where(db.Invoice.category.in_(filters.categories))

    if filters.mortgage_can_cover is not None:
        stmt = stmt.where(db.Invoice.mortgage_can_cover == filters.mortgage_can_cover)

    if filters.payment_date_from is not None:
        stmt = stmt.where(db.Invoice.payment_date >= filters.payment_date_from)

    if filters.payment_date_to is not None:
        stmt = stmt.where(db.Invoice.payment_date <= filters.payment_date_to)

    if filters.supplier_id is not None:
        stmt = stmt.where(db.Invoice.supplier_id == filters.supplier_id)

    rows = (await session.scalars(stmt)).unique().all()
    invoices = [invoice_to_domain(row) for row in rows]

    if filters.paid_statuses:
        allowed = set(filters.paid_statuses)
        invoices = [invoice for invoice in invoices if invoice_paid_status(invoice) in allowed]

    return invoices


async def get_invoice(session: AsyncSession, invoice_id: int) -> Invoice:
    """Return one expense invoice by id.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    invoice_id
        Primary key of the invoice.

    Returns
    -------
    Invoice
        Domain invoice with line items.

    Raises
    ------
    InvoiceNotFoundError
        If no row exists for the id.

    """
    row = await _get_invoice_row(session, invoice_id)
    return invoice_to_domain(row)


async def create_invoice(session: AsyncSession, data: NewInvoice) -> Invoice:
    """Insert a new expense invoice and optional line items.

    When line items are present, the stored net is their sum. Otherwise the net
    comes from the payload.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    data
        Validated new invoice fields and lines.

    Returns
    -------
    Invoice
        Persisted invoice with assigned ids.

    """
    log = logger.bind()
    if data.lines:
        net = quantize_price(sum((line.price_without_vat for line in data.lines), Decimal(0)))
    else:
        assert data.price_without_vat is not None
        net = data.price_without_vat

    supplier_id: int | None = None
    if data.supplier_id is not None:
        await require_supplier_id(session, data.supplier_id)
        supplier_id = data.supplier_id

    row = db.Invoice(
        name=data.name,
        category=data.category,
        note=data.note,
        price_without_vat=net,
        vat_rate_percent=data.vat_rate_percent,
        paid_amount=data.paid_amount,
        mortgage_can_cover=data.mortgage_can_cover,
        payment_date=data.payment_date,
        supplier_id=supplier_id,
    )
    for line in data.lines:
        row.lines.append(
            db.InvoiceLine(
                label=line.label,
                price_without_vat=line.price_without_vat,
            )
        )
    session.add(row)
    await session.flush()
    await session.refresh(row, attribute_names=["lines", "supplier"])
    saved = invoice_to_domain(row)
    log.bind(invoice_id=saved.id).info("create_invoice.created")
    return saved


async def update_invoice(session: AsyncSession, invoice_id: int, data: InvoiceUpdate) -> Invoice:
    """Apply header changes to an existing expense invoice.

    Only fields present in the update payload change. Net cannot be set while lines
    still exist.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    invoice_id
        Primary key of the invoice.
    data
        Partial header update.

    Returns
    -------
    Invoice
        Invoice after the change.

    Raises
    ------
    InvoiceNotFoundError
        If no row exists for the id.
    InvoiceNetDerivedError
        If the update sets net while lines exist.

    """
    log = logger.bind(invoice_id=invoice_id)
    row = await _get_invoice_row(session, invoice_id)
    fields_set = data.model_fields_set

    if "price_without_vat" in fields_set:
        if row.lines:
            raise InvoiceNetDerivedError(
                "cannot set price_without_vat while lines exist; change line prices instead"
            )
        if data.price_without_vat is not None:
            row.price_without_vat = data.price_without_vat

    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "category" in fields_set and data.category is not None:
        row.category = data.category
    if "note" in fields_set:
        row.note = data.note
    if "vat_rate_percent" in fields_set and data.vat_rate_percent is not None:
        row.vat_rate_percent = data.vat_rate_percent
    if "paid_amount" in fields_set and data.paid_amount is not None:
        row.paid_amount = data.paid_amount
    if "mortgage_can_cover" in fields_set and data.mortgage_can_cover is not None:
        row.mortgage_can_cover = data.mortgage_can_cover
    if "payment_date" in fields_set:
        row.payment_date = data.payment_date
    if "supplier_id" in fields_set:
        if data.supplier_id is not None:
            await require_supplier_id(session, data.supplier_id)
        row.supplier_id = data.supplier_id

    await session.flush()
    await session.refresh(row, attribute_names=["lines", "supplier"])
    saved = invoice_to_domain(row)
    log.info("update_invoice.updated")
    return saved


async def delete_invoice(session: AsyncSession, invoice_id: int) -> None:
    """Delete an expense invoice and its line items.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    invoice_id
        Primary key of the invoice.

    Raises
    ------
    InvoiceNotFoundError
        If no row exists for the id.

    """
    log = logger.bind(invoice_id=invoice_id)
    row = await _get_invoice_row(session, invoice_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_invoice.deleted")


async def add_line(session: AsyncSession, invoice_id: int, data: NewInvoiceLine) -> Invoice:
    """Append a line item and set the parent invoice net from all lines.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    invoice_id
        Primary key of the parent invoice.
    data
        New line label and net price.

    Returns
    -------
    Invoice
        Parent invoice after the line is added.

    Raises
    ------
    InvoiceNotFoundError
        If no invoice exists for the id.
    InvoiceBudgetHeaderLinkedError
        If a whole-invoice budget link exists for this invoice.

    """
    log = logger.bind(invoice_id=invoice_id)
    row = await _get_invoice_row(session, invoice_id)
    header_link_id = await session.scalar(
        select(db.BudgetItemLink.id).where(
            db.BudgetItemLink.invoice_id == invoice_id,
            db.BudgetItemLink.invoice_line_id.is_(None),
        )
    )
    if header_link_id is not None:
        raise InvoiceBudgetHeaderLinkedError(
            "cannot add a line while a whole-invoice budget link exists"
        )
    row.lines.append(
        db.InvoiceLine(
            label=data.label,
            price_without_vat=data.price_without_vat,
        )
    )
    _sync_net(row)
    await session.flush()
    await session.refresh(row, attribute_names=["lines", "supplier"])
    saved = invoice_to_domain(row)
    log.info("add_line.added")
    return saved


async def update_line(session: AsyncSession, line_id: int, data: InvoiceLineUpdate) -> Invoice:
    """Change a line item and refresh the parent invoice net.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    line_id
        Primary key of the line.
    data
        Partial line update.

    Returns
    -------
    Invoice
        Parent invoice after the line changes.

    Raises
    ------
    InvoiceLineNotFoundError
        If no line exists for the id.

    """
    log = logger.bind(line_id=line_id)
    line = await session.get(db.InvoiceLine, line_id)
    if line is None:
        raise InvoiceLineNotFoundError(f"invoice line {line_id} not found")

    fields_set = data.model_fields_set
    if "label" in fields_set and data.label is not None:
        line.label = data.label
    if "price_without_vat" in fields_set and data.price_without_vat is not None:
        line.price_without_vat = data.price_without_vat

    invoice = await _get_invoice_row(session, line.invoice_id)
    _sync_net(invoice)
    await session.flush()
    await session.refresh(invoice, attribute_names=["lines", "supplier"])
    saved = invoice_to_domain(invoice)
    log.bind(invoice_id=saved.id).info("update_line.updated")
    return saved


async def delete_line(session: AsyncSession, line_id: int) -> Invoice:
    """Remove a line item and refresh net when lines remain.

    When no lines remain, the invoice net stays at its last value.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    line_id
        Primary key of the line.

    Returns
    -------
    Invoice
        Parent invoice after the line is removed.

    Raises
    ------
    InvoiceLineNotFoundError
        If no line exists for the id.

    """
    log = logger.bind(line_id=line_id)
    line = await session.get(db.InvoiceLine, line_id)
    if line is None:
        raise InvoiceLineNotFoundError(f"invoice line {line_id} not found")

    invoice_id = line.invoice_id
    log = log.bind(invoice_id=invoice_id)
    await session.delete(line)
    await session.flush()

    invoice = await _get_invoice_row(session, invoice_id)
    _sync_net(invoice)
    await session.flush()
    await session.refresh(invoice, attribute_names=["lines", "supplier"])
    saved = invoice_to_domain(invoice)
    log.info("delete_line.deleted")
    return saved
