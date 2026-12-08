from __future__ import annotations

from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import equipment_item_from_row
from models import (
    EquipmentItem,
    EquipmentListFilters,
    EquipmentUpdate,
    NewEquipmentItem,
)


class EquipmentNotFoundError(Exception):
    """The requested equipment item id does not exist in the database."""


async def _get_equipment_row(session: AsyncSession, equipment_id: int) -> db.EquipmentItem:
    row = await session.get(db.EquipmentItem, equipment_id)
    if row is None:
        raise EquipmentNotFoundError(f"equipment {equipment_id} not found")
    return row


async def list_equipment(
    session: AsyncSession,
    filters: EquipmentListFilters | None = None,
) -> list[EquipmentItem]:
    """Return equipment catalog rows ordered by id, optionally filtered.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    filters
        Optional list filters. Omitted or empty fields do not restrict results.

    Returns
    -------
    list[EquipmentItem]
        Domain equipment items.

    """
    if filters is None:
        filters = EquipmentListFilters()

    stmt = select(db.EquipmentItem).order_by(db.EquipmentItem.id)

    if filters.rooms:
        rooms = [room.value for room in filters.rooms]
        stmt = stmt.where(db.EquipmentItem.room.in_(rooms))

    if filters.statuses:
        statuses = [status.value for status in filters.statuses]
        stmt = stmt.where(db.EquipmentItem.status.in_(statuses))

    if filters.item_type is not None:
        stmt = stmt.where(db.EquipmentItem.item_type == filters.item_type)

    rows = (await session.scalars(stmt)).all()
    return [equipment_item_from_row(row) for row in rows]


async def get_equipment(session: AsyncSession, equipment_id: int) -> EquipmentItem:
    """Return one equipment catalog row by id.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    equipment_id
        Primary key of the equipment item.

    Returns
    -------
    EquipmentItem
        Domain equipment item.

    Raises
    ------
    EquipmentNotFoundError
        If no row exists for the id.

    """
    row = await _get_equipment_row(session, equipment_id)
    return equipment_item_from_row(row)


async def create_equipment(session: AsyncSession, data: NewEquipmentItem) -> EquipmentItem:
    """Insert a new equipment catalog row.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    data
        Validated new equipment fields.

    Returns
    -------
    EquipmentItem
        Persisted item with assigned id.

    """
    log = logger.bind()
    row = db.EquipmentItem(
        room=data.room.value,
        name=data.name,
        website=data.website,
        price=data.price,
        status=data.status.value,
        note=data.note,
        item_type=data.item_type,
    )
    session.add(row)
    await session.flush()
    saved = equipment_item_from_row(row)
    log.bind(equipment_id=saved.id).info("create_equipment.created")
    return saved


async def update_equipment(
    session: AsyncSession,
    equipment_id: int,
    data: EquipmentUpdate,
) -> EquipmentItem:
    """Apply partial changes to an existing equipment catalog row.

    Only fields present in the update payload change.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    equipment_id
        Primary key of the equipment item.
    data
        Partial update.

    Returns
    -------
    EquipmentItem
        Item after the change.

    Raises
    ------
    EquipmentNotFoundError
        If no row exists for the id.

    """
    log = logger.bind(equipment_id=equipment_id)
    row = await _get_equipment_row(session, equipment_id)
    fields_set = data.model_fields_set

    if "room" in fields_set and data.room is not None:
        row.room = data.room.value
    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "website" in fields_set:
        row.website = data.website
    if "price" in fields_set:
        row.price = data.price
    if "status" in fields_set and data.status is not None:
        row.status = data.status.value
    if "note" in fields_set:
        row.note = data.note
    if "item_type" in fields_set:
        row.item_type = data.item_type

    await session.flush()
    saved = equipment_item_from_row(row)
    log.info("update_equipment.updated")
    return saved


async def delete_equipment(session: AsyncSession, equipment_id: int) -> None:
    """Delete an equipment catalog row.

    Parameters
    ----------
    session
        Open async SQLAlchemy session. The caller commits or rolls back.
    equipment_id
        Primary key of the equipment item.

    Raises
    ------
    EquipmentNotFoundError
        If no row exists for the id.

    """
    log = logger.bind(equipment_id=equipment_id)
    row = await _get_equipment_row(session, equipment_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_equipment.deleted")
