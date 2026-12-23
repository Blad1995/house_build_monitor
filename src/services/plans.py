from __future__ import annotations

from loguru import logger
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import floor_plan_from_row
from models.plan import (
    DEFAULT_VERSION_ID,
    KNOWN_FLOOR_IDS,
    PlanDrawing,
    PlanFloorDocumentEnvelope,
    PlanFloorIdMismatchError,
    PlanSlotView,
    SavePlanDrawing,
    UnknownFloorIdError,
)


def _ensure_known_floor(floor_id: str) -> None:
    if floor_id not in KNOWN_FLOOR_IDS:
        raise UnknownFloorIdError(f"unknown floor_id: {floor_id}")


async def list_plan_slots(session: AsyncSession) -> list[PlanSlotView]:
    """Return one slot per known floor, with saved drawing when a row exists."""
    result = await session.execute(select(db.FloorPlan))
    rows = {row.floor_id: row for row in result.scalars().all()}
    slots: list[PlanSlotView] = []
    for floor_id in KNOWN_FLOOR_IDS:
        row = rows.get(floor_id)
        if row is None:
            slots.append(PlanSlotView(floor_id=floor_id, drawing=None, updated_at=None))
            continue
        log = logger.bind(floor_id=floor_id)
        try:
            stored = floor_plan_from_row(row)
        except ValidationError:
            log.warning("list_plans.invalid_stored_document")
            slots.append(
                PlanSlotView(
                    floor_id=floor_id,
                    drawing=None,
                    updated_at=row.updated_at,
                ),
            )
            continue
        active = stored.envelope.versions[stored.envelope.active_version_id]
        slots.append(
            PlanSlotView(
                floor_id=floor_id,
                drawing=PlanDrawing.from_row(
                    floor_id=floor_id,
                    snapshot=active,
                    updated_at=stored.updated_at,
                ),
                updated_at=stored.updated_at,
            ),
        )
    return slots


async def get_active_drawing(session: AsyncSession, floor_id: str) -> PlanDrawing | None:
    """Load the active plan snapshot for one floor, if saved."""
    _ensure_known_floor(floor_id)
    row = await session.get(db.FloorPlan, floor_id)
    if row is None:
        return None
    stored = floor_plan_from_row(row)
    active = stored.envelope.versions[stored.envelope.active_version_id]
    return PlanDrawing.from_row(
        floor_id=floor_id,
        snapshot=active,
        updated_at=stored.updated_at,
    )


async def save_active_drawing(
    session: AsyncSession,
    floor_id: str,
    payload: SavePlanDrawing,
) -> PlanDrawing:
    """Upsert the default version snapshot for a floor."""
    log = logger.bind(floor_id=floor_id)
    _ensure_known_floor(floor_id)
    if payload.floor_id != floor_id:
        raise PlanFloorIdMismatchError("floor_id in body does not match path")
    snapshot = payload.to_snapshot()
    row = await session.get(db.FloorPlan, floor_id)
    if row is None:
        envelope = PlanFloorDocumentEnvelope(
            schema_version=1,
            floor_id=floor_id,
            active_version_id=DEFAULT_VERSION_ID,
            versions={DEFAULT_VERSION_ID: snapshot},
        )
        row = db.FloorPlan(
            floor_id=floor_id,
            document=envelope.model_dump(mode="json"),
        )
        session.add(row)
    else:
        stored = floor_plan_from_row(row)
        versions = dict(stored.envelope.versions)
        versions[DEFAULT_VERSION_ID] = snapshot
        envelope = stored.envelope.model_copy(
            update={
                "floor_id": floor_id,
                "versions": versions,
            },
        )
        row.document = envelope.model_dump(mode="json")
    await session.flush()
    await session.refresh(row)
    log.info("save_plan.saved")
    stored = floor_plan_from_row(row)
    active = stored.envelope.versions[stored.envelope.active_version_id]
    return PlanDrawing.from_row(
        floor_id=floor_id,
        snapshot=active,
        updated_at=stored.updated_at,
    )
