from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, require_user
from api.schemas import EquipmentResponse
from models import (
    EquipmentListFilters,
    EquipmentStatus,
    EquipmentUpdate,
    NewEquipmentItem,
    Room,
)
from services.equipment import (
    EquipmentNotFoundError,
    create_equipment,
    delete_equipment,
    get_equipment,
    list_equipment,
    update_equipment,
)

router = APIRouter(
    prefix="/equipment",
    tags=["equipment"],
    dependencies=[Depends(require_user)],
)


def _raise_equipment_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, EquipmentNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    raise exc


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EquipmentResponse)
async def post_equipment(
    data: NewEquipmentItem,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> EquipmentResponse:
    """Create an equipment catalog row."""
    saved = await create_equipment(session, data)
    return EquipmentResponse.from_item(saved)


@router.get("", response_model=list[EquipmentResponse])
async def get_equipment_list(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    room: Annotated[list[Room] | None, Query()] = None,
    status: Annotated[list[EquipmentStatus] | None, Query()] = None,
    item_type: str | None = None,
) -> list[EquipmentResponse]:
    """List equipment catalog rows, optionally filtered by query parameters."""
    log = logger.bind()
    filters = EquipmentListFilters(
        rooms=room or [],
        statuses=status or [],
        item_type=item_type,
    )
    rows = await list_equipment(session, filters)
    log.bind(result_count=len(rows)).debug("list_equipment.completed")
    return [EquipmentResponse.from_item(row) for row in rows]


@router.get("/{equipment_id}", response_model=EquipmentResponse)
async def get_equipment_by_id(
    equipment_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> EquipmentResponse:
    """Return one equipment catalog row by id."""
    log = logger.bind(equipment_id=equipment_id)
    try:
        item = await get_equipment(session, equipment_id)
    except EquipmentNotFoundError as exc:
        _raise_equipment_service_error(exc, log, event_prefix="get_equipment")
    return EquipmentResponse.from_item(item)


@router.patch("/{equipment_id}", response_model=EquipmentResponse)
async def patch_equipment(
    equipment_id: int,
    data: EquipmentUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> EquipmentResponse:
    """Update fields on an existing equipment catalog row."""
    log = logger.bind(equipment_id=equipment_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_equipment(session, equipment_id, data)
    except EquipmentNotFoundError as exc:
        _raise_equipment_service_error(exc, log, event_prefix="update_equipment")
    return EquipmentResponse.from_item(saved)


@router.delete("/{equipment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_equipment_by_id(
    equipment_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete an equipment catalog row."""
    log = logger.bind(equipment_id=equipment_id)
    try:
        await delete_equipment(session, equipment_id)
    except EquipmentNotFoundError as exc:
        _raise_equipment_service_error(exc, log, event_prefix="delete_equipment")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
