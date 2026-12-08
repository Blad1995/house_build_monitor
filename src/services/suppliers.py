from __future__ import annotations

from loguru import logger
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import supplier_to_domain
from models import NewSupplier, Supplier, SupplierUpdate


class SupplierNotFoundError(Exception):
    """The requested supplier id does not exist in the database."""


class SupplierInUseError(Exception):
    """The supplier is still linked to at least one invoice."""


async def _get_supplier_row(session: AsyncSession, supplier_id: int) -> db.Supplier:
    row = await session.get(db.Supplier, supplier_id)
    if row is None:
        raise SupplierNotFoundError(f"supplier {supplier_id} not found")
    return row


async def require_supplier_id(session: AsyncSession, supplier_id: int) -> None:
    """Raise when no supplier row exists for the given id."""
    await _get_supplier_row(session, supplier_id)


async def list_suppliers(session: AsyncSession) -> list[Supplier]:
    """Return all suppliers ordered by id."""
    rows = (await session.scalars(select(db.Supplier).order_by(db.Supplier.id))).all()
    return [supplier_to_domain(row) for row in rows]


async def get_supplier(session: AsyncSession, supplier_id: int) -> Supplier:
    """Return one supplier by id."""
    row = await _get_supplier_row(session, supplier_id)
    return supplier_to_domain(row)


async def create_supplier(session: AsyncSession, data: NewSupplier) -> Supplier:
    """Insert a new supplier."""
    log = logger.bind()
    row = db.Supplier(
        name=data.name,
        email=str(data.email),
        telephone=data.telephone,
        website=str(data.website) if data.website is not None else None,
        bank_account_number=data.bank_account_number,
    )
    session.add(row)
    await session.flush()
    saved = supplier_to_domain(row)
    log.bind(supplier_id=saved.id).info("create_supplier.created")
    return saved


async def update_supplier(
    session: AsyncSession,
    supplier_id: int,
    data: SupplierUpdate,
) -> Supplier:
    """Apply partial changes to an existing supplier."""
    log = logger.bind(supplier_id=supplier_id)
    row = await _get_supplier_row(session, supplier_id)
    fields_set = data.model_fields_set

    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "email" in fields_set and data.email is not None:
        row.email = str(data.email)
    if "telephone" in fields_set:
        row.telephone = data.telephone
    if "website" in fields_set:
        row.website = str(data.website) if data.website is not None else None
    if "bank_account_number" in fields_set and data.bank_account_number is not None:
        row.bank_account_number = data.bank_account_number

    await session.flush()
    saved = supplier_to_domain(row)
    log.info("update_supplier.updated")
    return saved


async def delete_supplier(session: AsyncSession, supplier_id: int) -> None:
    """Delete a supplier when no invoice references it."""
    log = logger.bind(supplier_id=supplier_id)
    row = await _get_supplier_row(session, supplier_id)

    count_stmt = (
        select(func.count()).select_from(db.Invoice).where(db.Invoice.supplier_id == supplier_id)
    )
    linked = int((await session.scalar(count_stmt)) or 0)
    if linked > 0:
        raise SupplierInUseError(
            f"supplier {supplier_id} is linked to {linked} invoice(s); unlink them first"
        )

    await session.delete(row)
    await session.flush()
    log.info("delete_supplier.deleted")
