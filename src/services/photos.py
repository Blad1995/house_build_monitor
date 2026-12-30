from __future__ import annotations

import asyncio
import atexit
import os
import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import PurePosixPath

from loguru import logger
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from database import models as db
from database.converter import photo_from_row
from models.photo import NewPhoto, Photo, PhotoListFilters, PhotoUpdate
from services.object_storage import ObjectStorage
from settings import get_settings

_ALLOWED_FORMATS: frozenset[str] = frozenset({"JPEG", "PNG", "WEBP"})
_FORMAT_TO_CONTENT_TYPE: dict[str, str] = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
}
_FORMAT_TO_EXTENSION: dict[str, str] = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}
_DISPLAY_MAX_LONG_EDGE = 1600
_DISPLAY_JPEG_QUALITY = 82
_WINDOWS_FORBIDDEN = re.compile(r'[\\/:*?"<>|]')


def _photo_cpu_workers() -> int:
    count = os.process_cpu_count()
    if count is None or count < 1:
        return 4
    return count


_DISPLAY_EXECUTOR = ThreadPoolExecutor(
    max_workers=_photo_cpu_workers(),
    thread_name_prefix="photo-display",
)
atexit.register(_DISPLAY_EXECUTOR.shutdown, wait=False)


class PhotoNotFoundError(Exception):
    """The requested photo id does not exist in the database."""


class PhotoLinkError(Exception):
    """The trade is missing a phase or belongs to a different phase."""


class PhotoTooLargeError(Exception):
    """The uploaded file exceeds the configured media size limit."""


class PhotoInvalidTypeError(Exception):
    """The uploaded bytes are not a supported image format."""


class PendingPhotoMove:
    """Storage keys to reconcile after the database transaction commits."""

    __slots__ = ("new_key", "old_key")

    def __init__(self, *, new_key: str, old_key: str) -> None:
        self.new_key = new_key
        self.old_key = old_key


def storage_slug(value: str) -> str:
    """Build a filesystem-safe slug segment from user-facing text."""
    folded = value.strip().casefold()
    hyphenated = re.sub(r"\s+", "-", folded)
    cleaned = _WINDOWS_FORBIDDEN.sub("", hyphenated)[:80]
    if not cleaned or cleaned in {".", ".."} or cleaned.startswith("~"):
        return "place"
    return cleaned


def normalize_place(place: str | None) -> str | None:
    """Trim place text, collapse whitespace, and map blank to null."""
    if place is None:
        return None
    collapsed = re.sub(r"\s+", " ", place.strip())
    return collapsed if collapsed else None


def _photo_key(
    *,
    photo_id: int,
    phase_name: str | None,
    original_extension: str,
) -> str:
    phase_slug = "~unassigned" if phase_name is None else storage_slug(phase_name)
    directory = PurePosixPath("photos") / phase_slug
    return str(directory / f"{photo_id}-original{original_extension}")


def _incoming_key(incoming_id: uuid.UUID, *, original_extension: str) -> str:
    directory = PurePosixPath("photos") / "incoming"
    return str(directory / f"{incoming_id}-original{original_extension}")


def _open_supported_image(body: bytes) -> tuple[Image.Image, str, str]:
    try:
        image = Image.open(BytesIO(body))
        image_format = image.format
    except UnidentifiedImageError as exc:
        raise PhotoInvalidTypeError("unsupported image format") from exc

    if image_format not in _ALLOWED_FORMATS:
        raise PhotoInvalidTypeError("unsupported image format")

    image.load()
    content_type = _FORMAT_TO_CONTENT_TYPE[image_format]
    extension = _FORMAT_TO_EXTENSION[image_format]
    return image, content_type, extension


def _rgb_exif_image(image: Image.Image) -> Image.Image:
    display_image = ImageOps.exif_transpose(image)
    if display_image.mode not in ("RGB", "L"):
        return display_image.convert("RGB")
    if display_image.mode == "L":
        return display_image.convert("RGB")
    return display_image


def _resized_display_image(image: Image.Image) -> Image.Image:
    width, height = image.size
    long_edge = max(width, height)
    if long_edge <= _DISPLAY_MAX_LONG_EDGE:
        return image
    scale = _DISPLAY_MAX_LONG_EDGE / long_edge
    new_width = max(1, int(width * scale))
    new_height = max(1, int(height * scale))
    return image.resize((new_width, new_height), resample=Image.Resampling.LANCZOS)


def validate_photo_upload(body: bytes) -> tuple[str, str, int, int]:
    """Validate upload bytes and return type, extension, and display size."""
    max_bytes = get_settings().media_max_bytes
    if len(body) > max_bytes:
        msg = f"upload exceeds maximum size of {max_bytes} bytes"
        raise PhotoTooLargeError(msg)

    image, content_type, extension = _open_supported_image(body)
    resized = _resized_display_image(_rgb_exif_image(image))
    display_width, display_height = resized.size
    return content_type, extension, display_width, display_height


def build_display_jpeg(body: bytes) -> bytes:
    """Encode the derived display JPEG from stored original bytes."""
    image, _, _ = _open_supported_image(body)
    resized = _resized_display_image(_rgb_exif_image(image))
    buffer = BytesIO()
    resized.save(buffer, format="JPEG", quality=_DISPLAY_JPEG_QUALITY, optimize=True)
    return buffer.getvalue()


async def encode_display_jpeg(body: bytes) -> bytes:
    """Encode the display JPEG off the event loop so concurrent requests overlap."""
    return await asyncio.get_running_loop().run_in_executor(
        _DISPLAY_EXECUTOR,
        build_display_jpeg,
        body,
    )


async def _validate_trade_link(
    session: AsyncSession,
    *,
    phase_id: int | None,
    trade_id: int | None,
) -> None:
    if trade_id is None:
        return
    if phase_id is None:
        raise PhotoLinkError("trade requires a phase")
    trade_row = await session.get(db.ScheduleTrade, trade_id)
    if trade_row is None:
        raise PhotoLinkError("trade requires a phase")
    if trade_row.phase_id != phase_id:
        raise PhotoLinkError("trade does not belong to the selected phase")


async def _load_photo_row(session: AsyncSession, photo_id: int) -> db.Photo:
    stmt = (
        select(db.Photo)
        .options(
            selectinload(db.Photo.phase),
            selectinload(db.Photo.trade),
        )
        .where(db.Photo.id == photo_id)
    )
    row = await session.scalar(stmt)
    if row is None:
        raise PhotoNotFoundError(f"photo {photo_id} not found")
    return row


def _delete_storage_keys(storage: ObjectStorage, keys: list[str]) -> None:
    for key in keys:
        storage.delete(key)


def rollback_pending_photo_move_new_keys(
    storage: ObjectStorage,
    pending_moves: list[PendingPhotoMove],
) -> None:
    """Delete copied objects when a batch relocate or detach does not finish."""
    for pending_move in pending_moves:
        storage.delete(pending_move.new_key)


async def create_photo(
    session: AsyncSession,
    storage: ObjectStorage,
    data: NewPhoto,
) -> Photo:
    """Persist a new photo and its original media object."""
    log = logger.bind(phase_id=data.phase_id, trade_id=data.trade_id)
    (
        content_type,
        extension,
        display_width,
        display_height,
    ) = await asyncio.get_running_loop().run_in_executor(
        _DISPLAY_EXECUTOR,
        validate_photo_upload,
        data.body,
    )
    log = log.bind(content_type=content_type, byte_size=len(data.body))

    await _validate_trade_link(session, phase_id=data.phase_id, trade_id=data.trade_id)

    name = data.name.strip()
    if not name:
        raise PhotoInvalidTypeError("name must not be blank")
    name = name[:200]

    place = normalize_place(data.place)
    phase_name: str | None = None
    if data.phase_id is not None:
        phase_row = await session.get(db.SchedulePhase, data.phase_id)
        if phase_row is None:
            raise PhotoLinkError(f"phase {data.phase_id} not found")
        phase_name = phase_row.name

    incoming_id = uuid.uuid4()
    incoming_key = _incoming_key(incoming_id, original_extension=extension)
    created_keys: list[str] = []

    try:
        storage.put(key=incoming_key, body=data.body)
        created_keys.append(incoming_key)

        row = db.Photo(
            kind=data.kind.value,
            name=name,
            description=data.description,
            place=place,
            phase_id=data.phase_id,
            trade_id=data.trade_id,
            original_key=incoming_key,
            content_type=content_type,
            display_width=display_width,
            display_height=display_height,
        )
        session.add(row)
        await session.flush()

        final_key = _photo_key(
            photo_id=row.id,
            phase_name=phase_name,
            original_extension=extension,
        )
        storage.move(source_key=incoming_key, dest_key=final_key)
        created_keys.remove(incoming_key)
        created_keys.append(final_key)

        row.original_key = final_key
        await session.flush()

        loaded = await _load_photo_row(session, row.id)
        log.bind(photo_id=loaded.id).info("create_photo.created")
        return photo_from_row(loaded)
    except Exception:
        _delete_storage_keys(storage, created_keys)
        raise


async def list_photos(
    session: AsyncSession, filters: PhotoListFilters | None = None
) -> list[Photo]:
    """Return photos newest first, optionally filtered."""
    if filters is None:
        filters = PhotoListFilters()

    stmt = (
        select(db.Photo)
        .options(
            selectinload(db.Photo.phase),
            selectinload(db.Photo.trade),
        )
        .order_by(db.Photo.created_at.desc(), db.Photo.id.desc())
    )

    if filters.phase_ids or filters.include_unassigned_phase:
        phase_conditions = []
        if filters.phase_ids:
            phase_conditions.append(db.Photo.phase_id.in_(filters.phase_ids))
        if filters.include_unassigned_phase:
            phase_conditions.append(db.Photo.phase_id.is_(None))
        stmt = stmt.where(or_(*phase_conditions))

    if filters.trade_ids or filters.include_unassigned_trade:
        trade_conditions = []
        if filters.trade_ids:
            trade_conditions.append(db.Photo.trade_id.in_(filters.trade_ids))
        if filters.include_unassigned_trade:
            trade_conditions.append(db.Photo.trade_id.is_(None))
        stmt = stmt.where(or_(*trade_conditions))

    if filters.place is not None:
        stmt = stmt.where(db.Photo.place == filters.place)

    if filters.query is not None:
        needle = f"%{filters.query.strip()}%"
        stmt = stmt.where(
            or_(
                db.Photo.name.ilike(needle),
                db.Photo.description.ilike(needle),
                db.Photo.place.ilike(needle),
            )
        )

    rows = (await session.scalars(stmt)).all()
    return [photo_from_row(row) for row in rows]


async def get_photo(session: AsyncSession, photo_id: int) -> Photo:
    """Return one photo by id."""
    row = await _load_photo_row(session, photo_id)
    return photo_from_row(row)


def _original_extension_from_key(original_key: str) -> str:
    suffix = PurePosixPath(original_key).suffix
    if not suffix:
        msg = "original storage key must include a file extension"
        raise ValueError(msg)
    return suffix


async def _resolve_phase_name_for_update(
    session: AsyncSession,
    *,
    phase_id: int | None,
    row: db.Photo,
) -> str | None:
    if phase_id is None:
        return None
    if phase_id == row.phase_id and row.phase is not None:
        return row.phase.name
    phase_row = await session.get(db.SchedulePhase, phase_id)
    if phase_row is None:
        raise PhotoLinkError(f"phase {phase_id} not found")
    return phase_row.name


async def update_photo(
    session: AsyncSession,
    storage: ObjectStorage,
    photo_id: int,
    data: PhotoUpdate,
) -> tuple[Photo, PendingPhotoMove | None]:
    """Update photo metadata and relocate stored files when the phase changes."""
    log = logger.bind(photo_id=photo_id, phase_id=data.phase_id, trade_id=data.trade_id)
    row = await _load_photo_row(session, photo_id)

    await _validate_trade_link(session, phase_id=data.phase_id, trade_id=data.trade_id)

    name = data.name.strip()
    if not name:
        raise PhotoInvalidTypeError("name must not be blank")
    name = name[:200]

    place = normalize_place(data.place)
    phase_changed = data.phase_id != row.phase_id
    place_changed = place != row.place
    pending_move: PendingPhotoMove | None = None

    if phase_changed or place_changed:
        phase_name = await _resolve_phase_name_for_update(
            session,
            phase_id=data.phase_id,
            row=row,
        )
        extension = _original_extension_from_key(row.original_key)
        new_key = _photo_key(
            photo_id=row.id,
            phase_name=phase_name,
            original_extension=extension,
        )
        old_key = row.original_key
        if new_key != old_key:
            created_keys: list[str] = []
            try:
                storage.put(key=new_key, body=storage.read(old_key))
                created_keys.append(new_key)
            except Exception:
                _delete_storage_keys(storage, created_keys)
                raise
            pending_move = PendingPhotoMove(new_key=new_key, old_key=old_key)
            row.original_key = new_key

    row.name = name
    row.description = data.description
    row.place = place
    row.phase_id = data.phase_id
    row.trade_id = data.trade_id
    await session.flush()

    loaded = await _load_photo_row(session, row.id)
    log.info("update_photo.updated")
    return photo_from_row(loaded), pending_move


async def _photos_linked_to_phase(session: AsyncSession, phase_id: int) -> list[db.Photo]:
    stmt = select(db.Photo).where(db.Photo.phase_id == phase_id)
    return list((await session.scalars(stmt)).all())


def _copy_photo_object(
    storage: ObjectStorage,
    *,
    old_key: str,
    new_key: str,
) -> PendingPhotoMove | None:
    if new_key == old_key:
        return None
    created_keys: list[str] = []
    try:
        storage.put(key=new_key, body=storage.read(old_key))
        created_keys.append(new_key)
    except Exception:
        _delete_storage_keys(storage, created_keys)
        raise
    return PendingPhotoMove(new_key=new_key, old_key=old_key)


async def detach_phase_photos(
    session: AsyncSession,
    *,
    phase_id: int,
    storage: ObjectStorage,
) -> list[PendingPhotoMove]:
    """Clear phase and trade links and move media under the unassigned phase slug."""
    log = logger.bind(phase_id=phase_id)
    rows = await _photos_linked_to_phase(session, phase_id=phase_id)
    pending_moves: list[PendingPhotoMove] = []
    try:
        for row in rows:
            extension = _original_extension_from_key(row.original_key)
            new_key = _photo_key(
                photo_id=row.id,
                phase_name=None,
                original_extension=extension,
            )
            pending_move = _copy_photo_object(
                storage,
                old_key=row.original_key,
                new_key=new_key,
            )
            if pending_move is not None:
                row.original_key = new_key
                pending_moves.append(pending_move)
            row.phase_id = None
            row.trade_id = None
        await session.flush()
    except Exception:
        rollback_pending_photo_move_new_keys(storage, pending_moves)
        raise
    log.bind(photo_count=len(rows)).info("detach_phase_photos.completed")
    return pending_moves


async def relocate_phase_photos(
    session: AsyncSession,
    *,
    phase_id: int,
    new_phase_name: str,
    storage: ObjectStorage,
) -> list[PendingPhotoMove]:
    """Move stored files when a schedule phase is renamed."""
    log = logger.bind(phase_id=phase_id)
    rows = await _photos_linked_to_phase(session, phase_id=phase_id)
    pending_moves: list[PendingPhotoMove] = []
    try:
        for row in rows:
            extension = _original_extension_from_key(row.original_key)
            new_key = _photo_key(
                photo_id=row.id,
                phase_name=new_phase_name,
                original_extension=extension,
            )
            pending_move = _copy_photo_object(
                storage,
                old_key=row.original_key,
                new_key=new_key,
            )
            if pending_move is not None:
                row.original_key = new_key
                pending_moves.append(pending_move)
        await session.flush()
    except Exception:
        rollback_pending_photo_move_new_keys(storage, pending_moves)
        raise
    log.bind(photo_count=len(rows)).info("relocate_phase_photos.completed")
    return pending_moves


async def delete_photo(
    session: AsyncSession,
    storage: ObjectStorage,
    photo_id: int,
) -> None:
    """Delete a photo row and its stored original."""
    log = logger.bind(photo_id=photo_id)
    row = await _load_photo_row(session, photo_id)
    original_key = row.original_key
    await session.delete(row)
    await session.flush()
    storage.delete(original_key)
    log.info("delete_photo.deleted")
