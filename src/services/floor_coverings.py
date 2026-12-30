from __future__ import annotations

import uuid
from pathlib import PurePosixPath

from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import floor_covering_from_row
from models.floor_covering import (
    FloorCovering,
    FloorCoveringInvalidTypeError,
    FloorCoveringNotFoundError,
    FloorCoveringTooLargeError,
    FloorCoveringUpdate,
    NewFloorCovering,
)
from services.object_storage import ObjectStorage
from services.photos import PhotoInvalidTypeError, PhotoTooLargeError, validate_photo_upload


def _covering_key(covering_id: int, *, original_extension: str) -> str:
    directory = PurePosixPath("floor-coverings")
    return str(directory / f"{covering_id}-original{original_extension}")


def _incoming_key(incoming_id: uuid.UUID, *, original_extension: str) -> str:
    directory = PurePosixPath("floor-coverings") / "incoming"
    return str(directory / f"{incoming_id}-original{original_extension}")


async def _load_covering_row(session: AsyncSession, covering_id: int) -> db.FloorCovering:
    row = await session.get(db.FloorCovering, covering_id)
    if row is None:
        raise FloorCoveringNotFoundError(f"floor covering {covering_id} not found")
    return row


async def create_floor_covering(
    session: AsyncSession,
    storage: ObjectStorage,
    data: NewFloorCovering,
) -> FloorCovering:
    """Persist a reusable floor-pattern image and its tile size."""
    try:
        content_type, extension, display_width, display_height = validate_photo_upload(
            data.body,
        )
    except PhotoTooLargeError as exc:
        raise FloorCoveringTooLargeError(str(exc)) from exc
    except PhotoInvalidTypeError as exc:
        raise FloorCoveringInvalidTypeError(str(exc)) from exc

    log = logger.bind(content_type=content_type, byte_size=len(data.body))
    incoming_id = uuid.uuid4()
    incoming_key = _incoming_key(incoming_id, original_extension=extension)
    created_keys: list[str] = []

    try:
        storage.put(key=incoming_key, body=data.body)
        created_keys.append(incoming_key)

        row = db.FloorCovering(
            name=data.name,
            original_key=incoming_key,
            content_type=content_type,
            display_width=display_width,
            display_height=display_height,
            tile_width_mm=data.tile_width_mm,
            tile_height_mm=data.tile_height_mm,
        )
        session.add(row)
        await session.flush()

        final_key = _covering_key(row.id, original_extension=extension)
        storage.move(source_key=incoming_key, dest_key=final_key)
        created_keys.remove(incoming_key)
        created_keys.append(final_key)

        row.original_key = final_key
        await session.flush()
        loaded = await _load_covering_row(session, row.id)
        log.bind(covering_id=loaded.id).info("create_floor_covering.created")
        return floor_covering_from_row(loaded)
    except Exception:
        for key in created_keys:
            storage.delete(key)
        raise


async def list_floor_coverings(session: AsyncSession) -> list[FloorCovering]:
    """Return floor coverings newest first."""
    stmt = select(db.FloorCovering).order_by(
        db.FloorCovering.created_at.desc(),
        db.FloorCovering.id.desc(),
    )
    result = await session.execute(stmt)
    return [floor_covering_from_row(row) for row in result.scalars().all()]


async def get_floor_covering(session: AsyncSession, covering_id: int) -> FloorCovering:
    """Load one floor covering by id."""
    row = await _load_covering_row(session, covering_id)
    return floor_covering_from_row(row)


async def update_floor_covering(
    session: AsyncSession,
    covering_id: int,
    data: FloorCoveringUpdate,
) -> FloorCovering:
    """Update covering name or tile size in millimetres."""
    row = await _load_covering_row(session, covering_id)
    if data.name is not None:
        row.name = data.name
    if data.tile_width_mm is not None:
        row.tile_width_mm = data.tile_width_mm
    if data.tile_height_mm is not None:
        row.tile_height_mm = data.tile_height_mm
    await session.flush()
    loaded = await _load_covering_row(session, covering_id)
    logger.bind(covering_id=covering_id).info("update_floor_covering.updated")
    return floor_covering_from_row(loaded)


async def delete_floor_covering(
    session: AsyncSession,
    storage: ObjectStorage,
    covering_id: int,
) -> None:
    """Delete a covering row and its stored original."""
    row = await _load_covering_row(session, covering_id)
    original_key = row.original_key
    await session.delete(row)
    await session.flush()
    storage.delete(original_key)
    logger.bind(covering_id=covering_id).info("delete_floor_covering.deleted")
