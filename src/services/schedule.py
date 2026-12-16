from __future__ import annotations

from loguru import logger
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import schedule_phase_from_row, schedule_trade_from_row
from models import (
    NewSchedulePhase,
    NewScheduleTrade,
    Schedule,
    SchedulePhase,
    SchedulePhaseUpdate,
    ScheduleTrade,
    ScheduleTradeUpdate,
)
from services.budgets import BudgetItemNotFoundError
from services.object_storage import ObjectStorage
from services.photos import (
    PendingPhotoMove,
    detach_phase_photos,
    relocate_phase_photos,
    rollback_pending_photo_move_new_keys,
)


class SchedulePhaseNotFoundError(Exception):
    """The schedule phase is missing, or that phase has no link to the budget item."""


class ScheduleTradeNotFoundError(Exception):
    """The schedule trade is missing, or that trade has no link to the budget item."""


class ScheduleDateOrderError(Exception):
    """Planned or actual dates are out of order on a schedule row."""


class ScheduleBudgetLinkExistsError(Exception):
    """That budget item is already linked to this phase or trade."""


def _schedule_phase_query():
    return select(db.SchedulePhase).options(
        selectinload(db.SchedulePhase.trades)
        .selectinload(db.ScheduleTrade.budget_links)
        .selectinload(db.ScheduleTradeBudgetLink.budget_item),
        selectinload(db.SchedulePhase.budget_links).selectinload(
            db.SchedulePhaseBudgetLink.budget_item
        ),
    )


def _schedule_trade_query():
    return select(db.ScheduleTrade).options(
        selectinload(db.ScheduleTrade.budget_links).selectinload(
            db.ScheduleTradeBudgetLink.budget_item
        ),
    )


def _apply_schedule_field_update(
    row: db.SchedulePhase | db.ScheduleTrade,
    data: SchedulePhaseUpdate | ScheduleTradeUpdate,
) -> None:
    fields_set = data.model_fields_set
    if "name" in fields_set and data.name is not None:
        row.name = data.name
    if "sort_order" in fields_set and data.sort_order is not None:
        row.sort_order = data.sort_order
    if "planned_start" in fields_set and data.planned_start is not None:
        row.planned_start = data.planned_start
    if "planned_end" in fields_set and data.planned_end is not None:
        row.planned_end = data.planned_end
    if "actual_start" in fields_set:
        row.actual_start = data.actual_start
    if "actual_end" in fields_set:
        row.actual_end = data.actual_end
    if "status" in fields_set and data.status is not None:
        row.status = data.status.value


def _check_row_date_order(row: db.SchedulePhase | db.ScheduleTrade) -> None:
    if row.planned_end < row.planned_start:
        msg = "planned end is before planned start"
        raise ScheduleDateOrderError(msg)
    if (
        row.actual_start is not None
        and row.actual_end is not None
        and row.actual_end < row.actual_start
    ):
        msg = "actual end is before actual start"
        raise ScheduleDateOrderError(msg)


async def _next_phase_sort_order(session: AsyncSession) -> int:
    max_order = await session.scalar(select(func.max(db.SchedulePhase.sort_order)))
    if max_order is None:
        return 0
    return max_order + 1


async def _next_trade_sort_order(session: AsyncSession, phase_id: int) -> int:
    max_order = await session.scalar(
        select(func.max(db.ScheduleTrade.sort_order)).where(db.ScheduleTrade.phase_id == phase_id)
    )
    if max_order is None:
        return 0
    return max_order + 1


async def _get_schedule_phase_row(session: AsyncSession, phase_id: int) -> db.SchedulePhase:
    stmt = _schedule_phase_query().where(db.SchedulePhase.id == phase_id)
    row = (await session.scalars(stmt)).unique().first()
    if row is None:
        raise SchedulePhaseNotFoundError(f"schedule phase {phase_id} not found")
    return row


async def _get_schedule_trade_row(session: AsyncSession, trade_id: int) -> db.ScheduleTrade:
    stmt = _schedule_trade_query().where(db.ScheduleTrade.id == trade_id)
    row = (await session.scalars(stmt)).unique().first()
    if row is None:
        raise ScheduleTradeNotFoundError(f"schedule trade {trade_id} not found")
    return row


async def _require_budget_item(session: AsyncSession, budget_item_id: int) -> None:
    row = await session.get(db.BudgetItem, budget_item_id)
    if row is None:
        raise BudgetItemNotFoundError(f"budget item {budget_item_id} not found")


async def list_schedule(session: AsyncSession) -> Schedule:
    """Return all schedule phases with nested trades and budget links."""
    stmt = _schedule_phase_query().order_by(db.SchedulePhase.sort_order, db.SchedulePhase.id)
    rows = (await session.scalars(stmt)).unique().all()
    phases = [schedule_phase_from_row(row) for row in rows]
    logger.bind(phase_count=len(phases)).info("list_schedule.completed")
    return Schedule(phases=phases)


async def create_schedule_phase(session: AsyncSession, data: NewSchedulePhase) -> SchedulePhase:
    """Insert a new schedule phase."""
    log = logger.bind()
    sort_order = (
        data.sort_order if data.sort_order is not None else await _next_phase_sort_order(session)
    )
    row = db.SchedulePhase(
        name=data.name,
        sort_order=sort_order,
        planned_start=data.planned_start,
        planned_end=data.planned_end,
        actual_start=data.actual_start,
        actual_end=data.actual_end,
        status=data.status.value,
    )
    session.add(row)
    await session.flush()
    log = log.bind(phase_id=row.id)
    loaded = await _get_schedule_phase_row(session, row.id)
    log.info("create_schedule_phase.created")
    return schedule_phase_from_row(loaded)


async def update_schedule_phase(
    session: AsyncSession,
    phase_id: int,
    data: SchedulePhaseUpdate,
    storage: ObjectStorage,
) -> tuple[SchedulePhase, list[PendingPhotoMove]]:
    """Apply partial changes to an existing schedule phase."""
    log = logger.bind(phase_id=phase_id)
    row = await _get_schedule_phase_row(session, phase_id)
    name_before = row.name
    _apply_schedule_field_update(row=row, data=data)
    _check_row_date_order(row)
    pending_moves: list[PendingPhotoMove] = []
    if "name" in data.model_fields_set and data.name is not None and data.name != name_before:
        pending_moves = await relocate_phase_photos(
            session,
            phase_id=phase_id,
            new_phase_name=row.name,
            storage=storage,
        )
    await session.flush()
    log.info("update_schedule_phase.updated")
    return schedule_phase_from_row(row), pending_moves


async def delete_schedule_phase(
    session: AsyncSession,
    phase_id: int,
    storage: ObjectStorage,
) -> list[PendingPhotoMove]:
    """Delete a schedule phase and its nested trades and budget links."""
    log = logger.bind(phase_id=phase_id)
    pending_moves = await detach_phase_photos(session, phase_id=phase_id, storage=storage)
    try:
        row = await _get_schedule_phase_row(session, phase_id)
        await session.delete(row)
        await session.flush()
    except Exception:
        rollback_pending_photo_move_new_keys(storage, pending_moves)
        raise
    log.info("delete_schedule_phase.deleted")
    return pending_moves


async def create_schedule_trade(
    session: AsyncSession,
    phase_id: int,
    data: NewScheduleTrade,
) -> ScheduleTrade:
    """Insert a new trade under an existing schedule phase."""
    log = logger.bind(phase_id=phase_id)
    phase_row = await session.get(db.SchedulePhase, phase_id)
    if phase_row is None:
        raise SchedulePhaseNotFoundError(f"schedule phase {phase_id} not found")

    sort_order = (
        data.sort_order
        if data.sort_order is not None
        else await _next_trade_sort_order(session, phase_id)
    )
    row = db.ScheduleTrade(
        phase_id=phase_id,
        name=data.name,
        sort_order=sort_order,
        planned_start=data.planned_start,
        planned_end=data.planned_end,
        actual_start=data.actual_start,
        actual_end=data.actual_end,
        status=data.status.value,
    )
    session.add(row)
    await session.flush()
    log = log.bind(trade_id=row.id)
    loaded = await _get_schedule_trade_row(session, row.id)
    log.info("create_schedule_trade.created")
    return schedule_trade_from_row(loaded)


async def update_schedule_trade(
    session: AsyncSession,
    trade_id: int,
    data: ScheduleTradeUpdate,
) -> ScheduleTrade:
    """Apply partial changes to an existing schedule trade."""
    log = logger.bind(trade_id=trade_id)
    row = await _get_schedule_trade_row(session, trade_id)
    _apply_schedule_field_update(row=row, data=data)
    _check_row_date_order(row)
    await session.flush()
    log.info("update_schedule_trade.updated")
    return schedule_trade_from_row(row)


async def delete_schedule_trade(session: AsyncSession, trade_id: int) -> None:
    """Delete a schedule trade and its budget links."""
    log = logger.bind(trade_id=trade_id)
    row = await _get_schedule_trade_row(session, trade_id)
    await session.delete(row)
    await session.flush()
    log.info("delete_schedule_trade.deleted")


async def link_schedule_phase_budget(
    session: AsyncSession,
    phase_id: int,
    budget_item_id: int,
) -> SchedulePhase:
    """Attach a budget item to a schedule phase."""
    log = logger.bind(phase_id=phase_id, budget_item_id=budget_item_id)
    await _require_budget_item(session, budget_item_id)
    phase_row = await _get_schedule_phase_row(session, phase_id)
    if any(link.budget_item_id == budget_item_id for link in phase_row.budget_links):
        raise ScheduleBudgetLinkExistsError(
            f"budget item {budget_item_id} is already linked to phase {phase_id}"
        )
    link_row = db.SchedulePhaseBudgetLink(
        phase_id=phase_id,
        budget_item_id=budget_item_id,
    )
    session.add(link_row)
    await session.flush()
    session.expire(phase_row, ["budget_links"])
    loaded = await _get_schedule_phase_row(session, phase_id)
    log.info("link_schedule_phase_budget.linked")
    return schedule_phase_from_row(loaded)


async def unlink_schedule_phase_budget(
    session: AsyncSession,
    phase_id: int,
    budget_item_id: int,
) -> SchedulePhase:
    """Remove a budget item link from a schedule phase."""
    log = logger.bind(phase_id=phase_id, budget_item_id=budget_item_id)
    phase_row = await _get_schedule_phase_row(session, phase_id)
    link_row = next(
        (link for link in phase_row.budget_links if link.budget_item_id == budget_item_id),
        None,
    )
    if link_row is None:
        raise SchedulePhaseNotFoundError(
            f"budget link for budget item {budget_item_id} not found on phase {phase_id}"
        )
    await session.delete(link_row)
    await session.flush()
    session.expire(phase_row, ["budget_links"])
    loaded = await _get_schedule_phase_row(session, phase_id)
    log.info("unlink_schedule_phase_budget.unlinked")
    return schedule_phase_from_row(loaded)


async def link_schedule_trade_budget(
    session: AsyncSession,
    trade_id: int,
    budget_item_id: int,
) -> ScheduleTrade:
    """Attach a budget item to a schedule trade."""
    log = logger.bind(trade_id=trade_id, budget_item_id=budget_item_id)
    await _require_budget_item(session, budget_item_id)
    trade_row = await _get_schedule_trade_row(session, trade_id)
    if any(link.budget_item_id == budget_item_id for link in trade_row.budget_links):
        raise ScheduleBudgetLinkExistsError(
            f"budget item {budget_item_id} is already linked to trade {trade_id}"
        )
    link_row = db.ScheduleTradeBudgetLink(
        trade_id=trade_id,
        budget_item_id=budget_item_id,
    )
    session.add(link_row)
    await session.flush()
    session.expire(trade_row, ["budget_links"])
    loaded = await _get_schedule_trade_row(session, trade_id)
    log.info("link_schedule_trade_budget.linked")
    return schedule_trade_from_row(loaded)


async def unlink_schedule_trade_budget(
    session: AsyncSession,
    trade_id: int,
    budget_item_id: int,
) -> ScheduleTrade:
    """Remove a budget item link from a schedule trade."""
    log = logger.bind(trade_id=trade_id, budget_item_id=budget_item_id)
    trade_row = await _get_schedule_trade_row(session, trade_id)
    link_row = next(
        (link for link in trade_row.budget_links if link.budget_item_id == budget_item_id),
        None,
    )
    if link_row is None:
        raise ScheduleTradeNotFoundError(
            f"budget link for budget item {budget_item_id} not found on trade {trade_id}"
        )
    await session.delete(link_row)
    await session.flush()
    session.expire(trade_row, ["budget_links"])
    loaded = await _get_schedule_trade_row(session, trade_id)
    log.info("unlink_schedule_trade_budget.unlinked")
    return schedule_trade_from_row(loaded)
