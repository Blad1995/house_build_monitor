from __future__ import annotations

from typing import Annotated, Any

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, get_object_storage, require_user
from api.schemas import PhotoResponse
from models.photo import MediaKind, NewPhoto, PhotoListFilters, PhotoUpdate
from services.object_storage import LocalFilesystemStorage
from services.photos import (
    PhotoInvalidTypeError,
    PhotoLinkError,
    PhotoNotFoundError,
    PhotoTooLargeError,
    create_photo,
    delete_photo,
    encode_display_jpeg,
    get_photo,
    list_photos,
    update_photo,
)

router = APIRouter(
    prefix="/photos",
    tags=["photos"],
    dependencies=[Depends(require_user)],
)


def _raise_photo_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, PhotoNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, PhotoLinkError):
        log.warning(f"{event_prefix}.link_error")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, PhotoTooLargeError):
        log.warning(f"{event_prefix}.too_large")
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail=str(exc)) from exc
    if isinstance(exc, PhotoInvalidTypeError):
        log.warning(f"{event_prefix}.invalid_type")
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(exc),
        ) from exc
    raise exc


def _photo_name_from_upload(file: UploadFile, name: str | None) -> str:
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


@router.post("", status_code=status.HTTP_201_CREATED, response_model=PhotoResponse)
async def post_photo(
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
    file: Annotated[UploadFile, File()],
    name: Annotated[str | None, Form()] = None,
    description: Annotated[str | None, Form()] = None,
    place: Annotated[str | None, Form()] = None,
    phase_id: Annotated[int | None, Form()] = None,
    trade_id: Annotated[int | None, Form()] = None,
) -> PhotoResponse:
    """Upload a construction photo with optional schedule metadata."""
    log = logger.bind(phase_id=phase_id, trade_id=trade_id)
    body = await file.read()
    photo_name = _photo_name_from_upload(file, name=name)
    payload = NewPhoto(
        kind=MediaKind.PHOTO,
        name=photo_name,
        description=description,
        place=place,
        phase_id=phase_id,
        trade_id=trade_id,
        content_type=file.content_type or "application/octet-stream",
        body=body,
    )
    try:
        saved = await create_photo(session, storage, payload)
    except (PhotoNotFoundError, PhotoLinkError, PhotoTooLargeError, PhotoInvalidTypeError) as exc:
        _raise_photo_service_error(exc, log, event_prefix="create_photo")
    except OSError as exc:
        log.warning("create_photo.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return PhotoResponse.from_photo(saved)


@router.get("", response_model=list[PhotoResponse])
async def get_photos_list(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    phase_id: Annotated[list[int] | None, Query()] = None,
    trade_id: Annotated[list[int] | None, Query()] = None,
    place: str | None = None,
    include_unassigned_phase: bool = False,
    include_unassigned_trade: bool = False,
    query: str | None = None,
) -> list[PhotoResponse]:
    """List photos, optionally filtered by schedule links and text."""
    log = logger.bind()
    filters = PhotoListFilters(
        phase_ids=phase_id or [],
        trade_ids=trade_id or [],
        place=place,
        include_unassigned_phase=include_unassigned_phase,
        include_unassigned_trade=include_unassigned_trade,
        query=query,
    )
    rows = await list_photos(session, filters)
    log.bind(result_count=len(rows)).debug("list_photos.completed")
    return [PhotoResponse.from_photo(row) for row in rows]


@router.get("/{photo_id}", response_model=PhotoResponse)
async def get_photo_by_id(
    photo_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> PhotoResponse:
    """Return one photo metadata row by id."""
    log = logger.bind(photo_id=photo_id)
    try:
        photo = await get_photo(session, photo_id)
    except PhotoNotFoundError as exc:
        _raise_photo_service_error(exc, log, event_prefix="get_photo")
    return PhotoResponse.from_photo(photo)


@router.get("/{photo_id}/display")
async def get_photo_display(
    photo_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> Response:
    """Return a JPEG derived from the stored original; it is not kept on disk."""
    log = logger.bind(photo_id=photo_id)
    try:
        photo = await get_photo(session, photo_id)
    except PhotoNotFoundError as exc:
        _raise_photo_service_error(exc, log, event_prefix="get_photo_display")
    try:
        original = storage.read(photo.original_key)
        content = await encode_display_jpeg(original)
    except PhotoInvalidTypeError as exc:
        _raise_photo_service_error(exc, log, event_prefix="get_photo_display")
    except OSError as exc:
        log.warning("get_photo_display.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return Response(
        content=content,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=86400"},
    )


@router.get("/{photo_id}/file")
async def get_photo_original(
    photo_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> Response:
    """Return the stored original image bytes."""
    log = logger.bind(photo_id=photo_id)
    try:
        photo = await get_photo(session, photo_id)
    except PhotoNotFoundError as exc:
        _raise_photo_service_error(exc, log, event_prefix="get_photo_file")
    try:
        content = storage.read(photo.original_key)
    except OSError as exc:
        log.warning("get_photo_file.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return Response(content=content, media_type=photo.content_type)


@router.patch("/{photo_id}", response_model=PhotoResponse)
async def patch_photo_by_id(
    photo_id: int,
    payload: PhotoUpdate,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> PhotoResponse:
    """Replace photo metadata; a phase change relocates stored files."""
    log = logger.bind(photo_id=photo_id, phase_id=payload.phase_id, trade_id=payload.trade_id)
    pending_move = None
    try:
        saved, pending_move = await update_photo(session, storage, photo_id, payload)
    except (PhotoNotFoundError, PhotoLinkError, PhotoInvalidTypeError) as exc:
        _raise_photo_service_error(exc, log, event_prefix="update_photo")
    except OSError as exc:
        log.warning("update_photo.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc

    try:
        await session.commit()
    except Exception:
        if pending_move is not None:
            try:
                storage.delete(pending_move.new_key)
            except OSError as cleanup_exc:
                log.warning(
                    "update_photo.cleanup_failed",
                    error_type=type(cleanup_exc).__name__,
                )
        await session.rollback()
        raise

    if pending_move is not None:
        try:
            storage.delete(pending_move.old_key)
        except OSError as exc:
            log.warning(
                "update_photo.old_key_delete_failed",
                error_type=type(exc).__name__,
            )

    return PhotoResponse.from_photo(saved)


@router.delete("/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_photo_by_id(
    photo_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
    storage: Annotated[LocalFilesystemStorage, Depends(get_object_storage)],
) -> Response:
    """Delete a photo and its stored original."""
    log = logger.bind(photo_id=photo_id)
    try:
        await delete_photo(session, storage, photo_id)
    except PhotoNotFoundError as exc:
        _raise_photo_service_error(exc, log, event_prefix="delete_photo")
    except OSError as exc:
        log.warning("delete_photo.storage_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_507_INSUFFICIENT_STORAGE,
            detail="media storage failed",
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
