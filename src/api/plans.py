from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from loguru import logger
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, require_user
from api.schemas import PlanDrawingResponse, PlanListResponse, SavePlanDrawingRequest
from models.plan import PlanFloorIdMismatchError, PlanValidationError, UnknownFloorIdError
from services.plan_export_pdf import render_plan_pdf
from services.plans import get_active_drawing, list_plan_slots, save_active_drawing

router = APIRouter(
    prefix="/plans",
    tags=["plans"],
    dependencies=[Depends(require_user)],
)


def _raise_plan_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, UnknownFloorIdError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, (PlanValidationError, PlanFloorIdMismatchError)):
        log.warning(f"{event_prefix}.validation_failed")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    if isinstance(exc, ValidationError):
        log.warning(f"{event_prefix}.validation_failed")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    raise exc


@router.get("", response_model=PlanListResponse)
async def get_plans(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> PlanListResponse:
    """List known floor slots and any saved drawings."""
    log = logger.bind()
    slots = await list_plan_slots(session)
    log.bind(slot_count=len(slots)).debug("list_plans.completed")
    return PlanListResponse.from_slots(slots)


@router.put("/{floor_id}", response_model=PlanDrawingResponse)
async def put_plan(
    floor_id: str,
    body: SavePlanDrawingRequest,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> PlanDrawingResponse:
    """Replace the active drawing snapshot for one floor."""
    log = logger.bind(floor_id=floor_id)
    try:
        saved = await save_active_drawing(session, floor_id=floor_id, payload=body)
    except (
        UnknownFloorIdError,
        PlanValidationError,
        PlanFloorIdMismatchError,
        ValidationError,
    ) as exc:
        _raise_plan_service_error(exc, log, event_prefix="save_plan")
    log.debug("save_plan.completed")
    return PlanDrawingResponse.from_drawing(saved)


@router.get("/{floor_id}/export.pdf")
async def get_plan_export_pdf(
    floor_id: str,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> Response:
    """Return a simplified dimensioned PDF for the active drawing on one floor."""
    log = logger.bind(floor_id=floor_id)
    try:
        drawing = await get_active_drawing(session, floor_id=floor_id)
    except UnknownFloorIdError as exc:
        _raise_plan_service_error(exc, log, event_prefix="export_plan")
    if drawing is None:
        log.warning("export_plan.no_drawing")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"no saved drawing for floor_id: {floor_id}",
        )
    pdf_bytes = render_plan_pdf(drawing)
    log.debug("export_plan.completed")
    return Response(content=pdf_bytes, media_type="application/pdf")
