from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, get_object_storage, require_user
from api.schemas import FloorCoveringResponse, FloorCoveringUpdateRequest
from models.floor_covering import (
    DEFAULT_TILE_HEIGHT_MM,
    DEFAULT_TILE_WIDTH_MM,
    FloorCoveringInvalidTypeError,
    FloorCoveringNotFoundError,
    FloorCoveringTooLargeError,
    NewFloorCovering,
)
from services.floor_coverings import (
    create_floor_covering,
    delete_floor_covering,
    get_floor_covering,
    list_floor_coverings,
    update_floor_covering,
)
from services.object_storage import LocalFilesystemStorage

router = APIRouter(
    prefix="/floor-coverings",
    tags=["floor-coverings"],
    dependencies=[Depends(require_user)],
)


def _raise_covering_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, FloorCoveringNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, FloorCoveringTooLargeError):
        log.warning(f"{event_prefix}.too_large")
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=str(exc)) from exc
    if isinstance(exc, FloorCoveringInvalidTypeError):
        log.warning(f"{event_prefix}.invalid_type")
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(exc),
        ) from exc
    raise exc


def _covering_name_from_upload(file: UploadFile, name: str | None) -> str:
    if name is not None:
        stripped = name.strip()
        if not stripped:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="name must not be blank",
            )
        return stripped
    filename = file.filename or "upload"
    stem = filename.rsplit(".", 1)[0].strip() if filename else "upload"
    if not stem:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="name must not be blank",
        )
    return stem


@router.post("", status_code=status.HTTP_201_CREATED, response_model=FloorCoveringResponse)
async def post_floor_covering(
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
    file: Annotated[UploadFile, File()],
    name: Annotated[str | None, Form()] = None,
    tile_width_mm: Annotated[int | None, Form()] = None,
    tile_height_mm: Annotated[int | None, Form()] = None,
) -> FloorCoveringResponse:
    """Upload a reusable floor pattern and store its millimetre tile size."""
    log = logger.bind()
    body = await file.read()
    covering_name = _covering_name_from_upload(file, name=name)
    payload = NewFloorCovering(
        name=covering_name,
        body=body,
        tile_width_mm=tile_width_mm if tile_width_mm is not None else DEFAULT_TILE_WIDTH_MM,
        tile_height_mm=tile_height_mm if tile_height_mm is not None else DEFAULT_TILE_HEIGHT_MM,
    )
    try:
        saved = await create_floor_covering(session, storage, payload)
    except (
        FloorCoveringNotFoundError,
        FloorCoveringTooLargeError,
        FloorCoveringInvalidTypeError,
    ) as exc:
        _raise_covering_service_error(exc, log, event_prefix="create_floor_covering")
    except OSError as exc:
        log.warning("create_floor_covering.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return FloorCoveringResponse.from_covering(saved)


@router.get("", response_model=list[FloorCoveringResponse])
async def get_floor_coverings_list(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> list[FloorCoveringResponse]:
    """List uploaded floor patterns, newest first."""
    coverings = await list_floor_coverings(session)
    return [FloorCoveringResponse.from_covering(item) for item in coverings]


@router.get("/{covering_id}", response_model=FloorCoveringResponse)
async def get_floor_covering_by_id(
    covering_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> FloorCoveringResponse:
    """Return one floor covering's metadata."""
    log = logger.bind(covering_id=covering_id)
    try:
        covering = await get_floor_covering(session, covering_id)
    except FloorCoveringNotFoundError as exc:
        _raise_covering_service_error(exc, log, event_prefix="get_floor_covering")
    return FloorCoveringResponse.from_covering(covering)


@router.get("/{covering_id}/image")
async def get_floor_covering_image(
    covering_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> Response:
    """Return the stored original pattern image."""
    log = logger.bind(covering_id=covering_id)
    try:
        covering = await get_floor_covering(session, covering_id)
    except FloorCoveringNotFoundError as exc:
        _raise_covering_service_error(exc, log, event_prefix="get_floor_covering_image")
    try:
        content = storage.read(covering.original_key)
    except OSError as exc:
        log.warning("get_floor_covering_image.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return Response(
        content=content,
        media_type=covering.content_type,
        headers={"Cache-Control": "private, max-age=86400"},
    )


@router.patch("/{covering_id}", response_model=FloorCoveringResponse)
async def patch_floor_covering(
    covering_id: int,
    payload: FloorCoveringUpdateRequest,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> FloorCoveringResponse:
    """Update covering name or millimetre tile size."""
    log = logger.bind(covering_id=covering_id)
    try:
        saved = await update_floor_covering(session, covering_id, payload)
    except FloorCoveringNotFoundError as exc:
        _raise_covering_service_error(exc, log, event_prefix="update_floor_covering")
    return FloorCoveringResponse.from_covering(saved)


@router.delete("/{covering_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_floor_covering_by_id(
    covering_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> None:
    """Remove a covering and its stored image."""
    log = logger.bind(covering_id=covering_id)
    try:
        await delete_floor_covering(session, storage, covering_id)
    except FloorCoveringNotFoundError as exc:
        _raise_covering_service_error(exc, log, event_prefix="delete_floor_covering")
    except OSError as exc:
        log.warning("delete_floor_covering.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
