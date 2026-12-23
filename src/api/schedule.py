from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from loguru import logger
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, get_object_storage, require_user
from api.schemas import SchedulePhaseResponse, ScheduleResponse, ScheduleTradeResponse
from models import NewSchedulePhase, NewScheduleTrade, SchedulePhaseUpdate, ScheduleTradeUpdate
from services.budgets import BudgetItemNotFoundError
from services.object_storage import LocalFilesystemStorage
from services.photos import PendingPhotoMove
from services.schedule import (
    ScheduleBudgetLinkExistsError,
    ScheduleDateOrderError,
    SchedulePhaseNotFoundError,
    ScheduleTradeNotFoundError,
    create_schedule_phase,
    create_schedule_trade,
    delete_schedule_phase,
    delete_schedule_trade,
    link_schedule_phase_budget,
    link_schedule_trade_budget,
    list_schedule,
    unlink_schedule_phase_budget,
    unlink_schedule_trade_budget,
    update_schedule_phase,
    update_schedule_trade,
)

router = APIRouter(
    prefix="/schedule",
    tags=["schedule"],
    dependencies=[Depends(require_user)],
)


class ScheduleBudgetLinkBody(BaseModel):
    budget_item_id: int


def _raise_schedule_phase_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, SchedulePhaseNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, ScheduleDateOrderError):
        log.warning(f"{event_prefix}.date_order")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    raise exc


def _raise_schedule_trade_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, ScheduleTradeNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, ScheduleDateOrderError):
        log.warning(f"{event_prefix}.date_order")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    raise exc


def _raise_schedule_budget_link_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, BudgetItemNotFoundError):
        log.warning(f"{event_prefix}.budget_item_not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, SchedulePhaseNotFoundError):
        event = "budget_link_not_found" if str(exc).startswith("budget link") else "phase_not_found"
        log.warning(f"{event_prefix}.{event}")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, ScheduleTradeNotFoundError):
        event = "budget_link_not_found" if str(exc).startswith("budget link") else "trade_not_found"
        log.warning(f"{event_prefix}.{event}")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, ScheduleBudgetLinkExistsError):
        log.warning(f"{event_prefix}.already_linked")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    raise exc


def _rollback_pending_photo_moves(
    storage: LocalFilesystemStorage,
    pending_moves: list[PendingPhotoMove],
    log: Any,
    *,
    event_prefix: str,
) -> None:
    for pending_move in pending_moves:
        for key in pending_move.new_keys:
            try:
                storage.delete(key)
            except OSError as cleanup_exc:
                log.warning(
                    f"{event_prefix}.cleanup_failed",
                    error_type=type(cleanup_exc).__name__,
                )


def _delete_old_photo_keys_after_commit(
    storage: LocalFilesystemStorage,
    pending_moves: list[PendingPhotoMove],
    log: Any,
    *,
    event_prefix: str,
) -> None:
    for pending_move in pending_moves:
        for key in pending_move.old_keys:
            try:
                storage.delete(key)
            except OSError as exc:
                log.warning(
                    f"{event_prefix}.old_key_delete_failed",
                    error_type=type(exc).__name__,
                )


@router.get("", response_model=ScheduleResponse)
async def get_schedule(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> ScheduleResponse:
    """Return the construction schedule with phases, trades, and budget links."""
    result = await list_schedule(session)
    return ScheduleResponse.from_schedule(result)


@router.post("/phases", status_code=status.HTTP_201_CREATED, response_model=SchedulePhaseResponse)
async def post_schedule_phase(
    data: NewSchedulePhase,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SchedulePhaseResponse:
    """Create a new schedule phase."""
    saved = await create_schedule_phase(session, data)
    return SchedulePhaseResponse.from_phase(saved)


@router.patch("/phases/{phase_id}", response_model=SchedulePhaseResponse)
async def patch_schedule_phase(
    phase_id: int,
    data: SchedulePhaseUpdate,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> SchedulePhaseResponse:
    """Update fields on an existing schedule phase."""
    log = logger.bind(phase_id=phase_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    pending_moves: list[PendingPhotoMove] = []
    try:
        saved, pending_moves = await update_schedule_phase(session, phase_id, data, storage)
    except (SchedulePhaseNotFoundError, ScheduleDateOrderError) as exc:
        _raise_schedule_phase_error(exc, log, event_prefix="update_schedule_phase")
    except OSError as exc:
        log.warning("update_schedule_phase.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc

    try:
        await session.commit()
    except Exception:
        _rollback_pending_photo_moves(
            storage,
            pending_moves,
            log,
            event_prefix="update_schedule_phase",
        )
        await session.rollback()
        raise

    _delete_old_photo_keys_after_commit(
        storage,
        pending_moves,
        log,
        event_prefix="update_schedule_phase",
    )
    return SchedulePhaseResponse.from_phase(saved)


@router.delete("/phases/{phase_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_schedule_phase_by_id(
    phase_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> Response:
    """Delete a schedule phase and its nested trades and budget links."""
    log = logger.bind(phase_id=phase_id)
    pending_moves: list[PendingPhotoMove] = []
    try:
        pending_moves = await delete_schedule_phase(session, phase_id, storage)
    except SchedulePhaseNotFoundError as exc:
        _raise_schedule_phase_error(exc, log, event_prefix="delete_schedule_phase")
    except OSError as exc:
        log.warning("delete_schedule_phase.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc

    try:
        await session.commit()
    except Exception:
        _rollback_pending_photo_moves(
            storage,
            pending_moves,
            log,
            event_prefix="delete_schedule_phase",
        )
        await session.rollback()
        raise

    _delete_old_photo_keys_after_commit(
        storage,
        pending_moves,
        log,
        event_prefix="delete_schedule_phase",
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/phases/{phase_id}/trades",
    status_code=status.HTTP_201_CREATED,
    response_model=ScheduleTradeResponse,
)
async def post_schedule_trade(
    phase_id: int,
    data: NewScheduleTrade,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> ScheduleTradeResponse:
    """Create a new trade on a schedule phase."""
    log = logger.bind(phase_id=phase_id)
    try:
        saved = await create_schedule_trade(session, phase_id, data)
    except SchedulePhaseNotFoundError as exc:
        _raise_schedule_phase_error(exc, log, event_prefix="create_schedule_trade")
    return ScheduleTradeResponse.from_trade(saved)


@router.patch("/trades/{trade_id}", response_model=ScheduleTradeResponse)
async def patch_schedule_trade(
    trade_id: int,
    data: ScheduleTradeUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> ScheduleTradeResponse:
    """Update fields on an existing schedule trade."""
    log = logger.bind(trade_id=trade_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_schedule_trade(session, trade_id, data)
    except (ScheduleTradeNotFoundError, ScheduleDateOrderError) as exc:
        _raise_schedule_trade_error(exc, log, event_prefix="update_schedule_trade")
    return ScheduleTradeResponse.from_trade(saved)


@router.delete("/trades/{trade_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_schedule_trade_by_id(
    trade_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete a schedule trade."""
    log = logger.bind(trade_id=trade_id)
    try:
        await delete_schedule_trade(session, trade_id)
    except ScheduleTradeNotFoundError as exc:
        _raise_schedule_trade_error(exc, log, event_prefix="delete_schedule_trade")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/phases/{phase_id}/budget-links", response_model=SchedulePhaseResponse)
async def post_schedule_phase_budget_link(
    phase_id: int,
    data: ScheduleBudgetLinkBody,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SchedulePhaseResponse:
    """Link a budget item to a schedule phase."""
    log = logger.bind(phase_id=phase_id, budget_item_id=data.budget_item_id)
    try:
        saved = await link_schedule_phase_budget(session, phase_id, data.budget_item_id)
    except (
        BudgetItemNotFoundError,
        SchedulePhaseNotFoundError,
        ScheduleBudgetLinkExistsError,
    ) as exc:
        _raise_schedule_budget_link_error(exc, log, event_prefix="link_schedule_phase_budget")
    return SchedulePhaseResponse.from_phase(saved)


@router.delete(
    "/phases/{phase_id}/budget-links/{budget_item_id}",
    response_model=SchedulePhaseResponse,
)
async def delete_schedule_phase_budget_link(
    phase_id: int,
    budget_item_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SchedulePhaseResponse:
    """Remove a budget item link from a schedule phase."""
    log = logger.bind(phase_id=phase_id, budget_item_id=budget_item_id)
    try:
        saved = await unlink_schedule_phase_budget(session, phase_id, budget_item_id)
    except SchedulePhaseNotFoundError as exc:
        _raise_schedule_budget_link_error(exc, log, event_prefix="unlink_schedule_phase_budget")
    return SchedulePhaseResponse.from_phase(saved)


@router.post("/trades/{trade_id}/budget-links", response_model=ScheduleTradeResponse)
async def post_schedule_trade_budget_link(
    trade_id: int,
    data: ScheduleBudgetLinkBody,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> ScheduleTradeResponse:
    """Link a budget item to a schedule trade."""
    log = logger.bind(trade_id=trade_id, budget_item_id=data.budget_item_id)
    try:
        saved = await link_schedule_trade_budget(session, trade_id, data.budget_item_id)
    except (
        BudgetItemNotFoundError,
        ScheduleTradeNotFoundError,
        ScheduleBudgetLinkExistsError,
    ) as exc:
        _raise_schedule_budget_link_error(exc, log, event_prefix="link_schedule_trade_budget")
    return ScheduleTradeResponse.from_trade(saved)


@router.delete(
    "/trades/{trade_id}/budget-links/{budget_item_id}",
    response_model=ScheduleTradeResponse,
)
async def delete_schedule_trade_budget_link(
    trade_id: int,
    budget_item_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> ScheduleTradeResponse:
    """Remove a budget item link from a schedule trade."""
    log = logger.bind(trade_id=trade_id, budget_item_id=budget_item_id)
    try:
        saved = await unlink_schedule_trade_budget(session, trade_id, budget_item_id)
    except ScheduleTradeNotFoundError as exc:
        _raise_schedule_budget_link_error(exc, log, event_prefix="unlink_schedule_trade_budget")
    return ScheduleTradeResponse.from_trade(saved)
