from __future__ import annotations

from decimal import Decimal

from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import budget_item_to_domain
from models import (
    BudgetItem,
    BudgetItemLink,
    BudgetItemLinkView,
    BudgetItemListView,
    BudgetItemUpdate,
    BudgetItemView,
    NewBudgetItem,
    NewBudgetItemLink,
)
from models.price import quantize_price
from services.invoices import InvoiceLineNotFoundError, InvoiceNotFoundError, price_with_vat


class BudgetItemNotFoundError(Exception):
    """The requested budget item id does not exist in the database."""


class BudgetLinkNotFoundError(Exception):
    """The requested budget item link id does not exist on this item."""


class BudgetLinkInvoiceMismatchError(Exception):
    """The invoice line does not belong to the given invoice."""


class BudgetLinkInvoiceHasLinesError(Exception):
    """The invoice has line items or a header link, so this link type is not allowed."""


class BudgetLinkLineAlreadyLinkedError(Exception):
    """That invoice line is already linked to a budget item."""


class BudgetLinkHeaderAlreadyLinkedError(Exception):
    """That invoice already has a whole-invoice budget link."""


def _budget_items_query():
    return select(db.BudgetItem).options(
        selectinload(db.BudgetItem.links).selectinload(db.BudgetItemLink.invoice),
        selectinload(db.BudgetItem.links).selectinload(db.BudgetItemLink.invoice_line),
        selectinload(db.BudgetItem.schedule_phase_links),
        selectinload(db.BudgetItem.schedule_trade_links),
    )


def _link_view_from_stored_link(link: BudgetItemLink) -> BudgetItemLinkView:
    gross = price_with_vat(link.net, link.vat_rate_percent)
    return BudgetItemLinkView(
        id=link.id,
        budget_item_id=link.budget_item_id,
        invoice_id=link.invoice_id,
        invoice_line_id=link.invoice_line_id,
        invoice_name=link.invoice_name,
        line_label=link.line_label,
        net=link.net,
        vat_rate_percent=link.vat_rate_percent,
        gross=gross,
    )


def budget_item_view_from_domain(item: BudgetItem) -> BudgetItemView:
    """Build a budget item API view with computed gross links and real price."""
    link_views = [_link_view_from_stored_link(link) for link in item.links]
    if not link_views:
        real_price: Decimal | None = None
    else:
        real_price = quantize_price(sum((lv.gross for lv in link_views), Decimal(0)))
    return BudgetItemView(
        id=item.id,
        name=item.name,
        category=item.category,
        note=item.note,
        planned_price=item.planned_price,
        real_price=real_price,
        links=link_views,
    )


def _log_link_meta(log, view: BudgetItemView, *, invoice_id: int | None, line_id: int | None):
    link_kind = "line" if line_id is not None else "invoice" if invoice_id is not None else None
    bound = log.bind(
        budget_item_id=view.id,
        link_count=len(view.links),
        real_price_set=view.real_price is not None,
    )
    if invoice_id is not None:
        bound = bound.bind(invoice_id=invoice_id)
    bound = bound.bind(line_id=line_id)
    if link_kind is not None:
        bound = bound.bind(link_kind=link_kind)
    return bound


async def _get_budget_item_row(session: AsyncSession, item_id: int) -> db.BudgetItem:
    stmt = _budget_items_query().where(db.BudgetItem.id == item_id)
    row = (await session.scalars(stmt)).unique().first()
    if row is None:
        raise BudgetItemNotFoundError(f"budget item {item_id} not found")
    return row


async def _invoice_header_link_id(session: AsyncSession, invoice_id: int) -> int | None:
    return await session.scalar(
        select(db.BudgetItemLink.id).where(
            db.BudgetItemLink.invoice_id == invoice_id,
            db.BudgetItemLink.invoice_line_id.is_(None),
        )
    )


async def _line_link_id(session: AsyncSession, invoice_line_id: int) -> int | None:
    return await session.scalar(
        select(db.BudgetItemLink.id).where(
            db.BudgetItemLink.invoice_line_id == invoice_line_id,
        )
    )


async def list_budget_items(session: AsyncSession) -> BudgetItemListView:
    """Return all budget items with computed real prices and list totals."""
    rows = (await session.scalars(_budget_items_query().order_by(db.BudgetItem.id))).unique().all()
    items = [budget_item_view_from_domain(budget_item_to_domain(row)) for row in rows]
    total_planned = quantize_price(sum((item.planned_price for item in items), Decimal(0)))
    total_real = quantize_price(
        sum(
            (item.real_price for item in items if item.real_price is not None),
            Decimal(0),
        )
    )
    link_count = sum(len(item.links) for item in items)
    items_with_real_price = sum(1 for item in items if item.real_price is not None)
    logger.bind(
        item_count=len(items),
        link_count=link_count,
        items_with_real_price=items_with_real_price,
    ).info("list_budget_items.completed")
    return BudgetItemListView(
        items=items,
        total_planned=total_planned,
        total_real=total_real,
    )


async def create_budget_item(session: AsyncSession, data: NewBudgetItem) -> BudgetItemView:
    """Insert a new budget item."""
    log = logger.bind()
    row = db.BudgetItem(
        name=data.name,
        category=data.category,
        note=data.note,
        planned_price=data.planned_price,
    )
    session.add(row)
    await session.flush()
    view = BudgetItemView(
        id=row.id,
        name=row.name,
        category=row.category,
        note=row.note,
        planned_price=row.planned_price,
        real_price=None,
        links=[],
    )
    _log_link_meta(log, view, invoice_id=None, line_id=None).info("create_budget_item.created")
    return view


async def update_budget_item(
    session: AsyncSession,
    item_id: int,
    data: BudgetItemUpdate,
) -> BudgetItemView:
    """Apply partial changes to an existing budget item."""
    log = logger.bind(budget_item_id=item_id)
    row = await _get_budget_item_row(session, item_id)
    fields_set = data.model_fields_set

    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "category" in fields_set and data.category is not None:
        row.category = data.category
    if "note" in fields_set:
        row.note = data.note
    if "planned_price" in fields_set and data.planned_price is not None:
        row.planned_price = data.planned_price

    await session.flush()
    view = budget_item_view_from_domain(budget_item_to_domain(row))
    _log_link_meta(log, view, invoice_id=None, line_id=None).info("update_budget_item.updated")
    return view


async def delete_budget_item(session: AsyncSession, item_id: int) -> None:
    """Delete a budget item and its links."""
    log = logger.bind(budget_item_id=item_id)
    row = await _get_budget_item_row(session, item_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_budget_item.deleted")


async def link_budget_item(
    session: AsyncSession,
    item_id: int,
    data: NewBudgetItemLink,
) -> BudgetItemView:
    """Attach an invoice line or header invoice to a budget item."""
    log = logger.bind(budget_item_id=item_id)
    item_row = await _get_budget_item_row(session, item_id)

    invoice_row = (
        (
            await session.scalars(
                select(db.Invoice)
                .where(db.Invoice.id == data.invoice_id)
                .options(selectinload(db.Invoice.lines))
            )
        )
        .unique()
        .first()
    )
    if invoice_row is None:
        raise InvoiceNotFoundError(f"invoice {data.invoice_id} not found")

    line_id = data.invoice_line_id
    if line_id is not None:
        line_row = await session.get(db.InvoiceLine, line_id)
        if line_row is None:
            raise InvoiceLineNotFoundError(f"line {line_id} not found")
        if line_row.invoice_id != data.invoice_id:
            raise BudgetLinkInvoiceMismatchError(
                f"line {line_id} does not belong to invoice {data.invoice_id}"
            )
        if await _invoice_header_link_id(session, data.invoice_id) is not None:
            raise BudgetLinkInvoiceHasLinesError(
                f"invoice {data.invoice_id} already has a whole-invoice budget link"
            )
        if await _line_link_id(session, line_id) is not None:
            raise BudgetLinkLineAlreadyLinkedError(f"line {line_id} is already linked")
        link_row = db.BudgetItemLink(
            budget_item_id=item_id,
            invoice_id=data.invoice_id,
            invoice_line_id=line_id,
        )
        link_row.budget_item = item_row
        link_row.invoice = invoice_row
        link_row.invoice_line = line_row
    else:
        if invoice_row.lines:
            raise BudgetLinkInvoiceHasLinesError(
                f"invoice {data.invoice_id} has line items; link a line instead"
            )
        if await _invoice_header_link_id(session, data.invoice_id) is not None:
            raise BudgetLinkHeaderAlreadyLinkedError(
                f"invoice {data.invoice_id} already has a whole-invoice budget link"
            )
        link_row = db.BudgetItemLink(
            budget_item_id=item_id,
            invoice_id=data.invoice_id,
            invoice_line_id=None,
        )
        link_row.budget_item = item_row
        link_row.invoice = invoice_row
        link_row.invoice_line = None

    session.add(link_row)
    await session.flush()
    view = budget_item_view_from_domain(budget_item_to_domain(item_row))
    _log_link_meta(
        log,
        view,
        invoice_id=data.invoice_id,
        line_id=line_id,
    ).info("link_budget_item.linked")
    return view


async def unlink_budget_item(
    session: AsyncSession,
    item_id: int,
    link_id: int,
) -> BudgetItemView:
    """Remove one budget link from an item."""
    log = logger.bind(budget_item_id=item_id, link_id=link_id)
    item_row = await _get_budget_item_row(session, item_id)
    link_row = next((link for link in item_row.links if link.id == link_id), None)
    if link_row is None:
        raise BudgetLinkNotFoundError(f"budget link {link_id} not found on item {item_id}")
    invoice_id = link_row.invoice_id
    line_id = link_row.invoice_line_id
    await session.delete(link_row)
    item_row.links.remove(link_row)
    await session.flush()
    view = budget_item_view_from_domain(budget_item_to_domain(item_row))
    _log_link_meta(log, view, invoice_id=invoice_id, line_id=line_id).info(
        "unlink_budget_item.unlinked"
    )
    return view
