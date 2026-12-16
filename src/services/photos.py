from __future__ import annotations

import re
import uuid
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

    __slots__ = ("new_keys", "old_keys")

    def __init__(self, *, new_keys: tuple[str, str], old_keys: tuple[str, str]) -> None:
        self.new_keys = new_keys
        self.old_keys = old_keys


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


def _photo_keys(
    *,
    photo_id: int,
    phase_name: str | None,
    place: str | None,
    original_extension: str,
) -> tuple[str, str]:
    phase_slug = "~unassigned" if phase_name is None else storage_slug(phase_name)
    place_slug = "~unplaced" if place is None else storage_slug(place)
    base = PurePosixPath("photos") / phase_slug / place_slug / str(photo_id)
    original_key = str(base / f"original{original_extension}")
    display_key = str(base / "display.jpg")
    return original_key, display_key


def _incoming_keys(incoming_id: uuid.UUID, *, original_extension: str) -> tuple[str, str]:
    base = PurePosixPath("photos") / "incoming" / str(incoming_id)
    return str(base / f"original{original_extension}"), str(base / "display.jpg")


def _process_image(body: bytes) -> tuple[bytes, bytes, str, str, int, int]:
    """Validate image bytes and build original and display JPEG payloads."""
    max_bytes = get_settings().media_max_bytes
    if len(body) > max_bytes:
        msg = f"upload exceeds maximum size of {max_bytes} bytes"
        raise PhotoTooLargeError(msg)

    try:
        image = Image.open(BytesIO(body))
        image_format = image.format
    except UnidentifiedImageError as exc:
        raise PhotoInvalidTypeError("unsupported image format") from exc

    if image_format not in _ALLOWED_FORMATS:
        raise PhotoInvalidTypeError("unsupported image format")

    content_type = _FORMAT_TO_CONTENT_TYPE[image_format]
    extension = _FORMAT_TO_EXTENSION[image_format]
    original_bytes = body

    display_image = ImageOps.exif_transpose(image)
    if display_image.mode not in ("RGB", "L"):
        display_image = display_image.convert("RGB")
    elif display_image.mode == "L":
        display_image = display_image.convert("RGB")

    width, height = display_image.size
    long_edge = max(width, height)
    if long_edge > _DISPLAY_MAX_LONG_EDGE:
        scale = _DISPLAY_MAX_LONG_EDGE / long_edge
        new_width = max(1, int(width * scale))
        new_height = max(1, int(height * scale))
        display_image = display_image.resize(
            (new_width, new_height),
            resample=Image.Resampling.LANCZOS,
        )

    display_width, display_height = display_image.size
    buffer = BytesIO()
    display_image.save(buffer, format="JPEG", quality=_DISPLAY_JPEG_QUALITY, optimize=True)
    display_bytes = buffer.getvalue()
    return original_bytes, display_bytes, content_type, extension, display_width, display_height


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
        _delete_storage_keys(storage, list(pending_move.new_keys))


async def create_photo(
    session: AsyncSession,
    storage: ObjectStorage,
    data: NewPhoto,
) -> Photo:
    """Persist a new photo and its media objects."""
    log = logger.bind(phase_id=data.phase_id, trade_id=data.trade_id)
    original_bytes, display_bytes, content_type, extension, display_width, display_height = (
        _process_image(data.body)
    )
    log = log.bind(content_type=content_type, byte_size=len(original_bytes))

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
    incoming_original_key, incoming_display_key = _incoming_keys(
        incoming_id,
        original_extension=extension,
    )
    created_keys: list[str] = []

    try:
        storage.put(key=incoming_original_key, body=original_bytes)
        created_keys.append(incoming_original_key)
        storage.put(key=incoming_display_key, body=display_bytes)
        created_keys.append(incoming_display_key)

        row = db.Photo(
            kind=data.kind.value,
            name=name,
            description=data.description,
            place=place,
            phase_id=data.phase_id,
            trade_id=data.trade_id,
            original_key=incoming_original_key,
            display_key=incoming_display_key,
            content_type=content_type,
            display_width=display_width,
            display_height=display_height,
        )
        session.add(row)
        await session.flush()

        final_original_key, final_display_key = _photo_keys(
            photo_id=row.id,
            phase_name=phase_name,
            place=place,
            original_extension=extension,
        )
        storage.move(source_key=incoming_original_key, dest_key=final_original_key)
        created_keys.remove(incoming_original_key)
        created_keys.append(final_original_key)
        storage.move(source_key=incoming_display_key, dest_key=final_display_key)
        created_keys.remove(incoming_display_key)
        created_keys.append(final_display_key)

        row.original_key = final_original_key
        row.display_key = final_display_key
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
    """Update photo metadata and relocate stored files when phase or place changes."""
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
        new_original_key, new_display_key = _photo_keys(
            photo_id=row.id,
            phase_name=phase_name,
            place=place,
            original_extension=extension,
        )
        old_original_key = row.original_key
        old_display_key = row.display_key
        if (new_original_key, new_display_key) != (old_original_key, old_display_key):
            created_keys: list[str] = []
            try:
                storage.put(key=new_original_key, body=storage.read(old_original_key))
                created_keys.append(new_original_key)
                storage.put(key=new_display_key, body=storage.read(old_display_key))
                created_keys.append(new_display_key)
            except Exception:
                _delete_storage_keys(storage, created_keys)
                raise
            pending_move = PendingPhotoMove(
                new_keys=(new_original_key, new_display_key),
                old_keys=(old_original_key, old_display_key),
            )
            row.original_key = new_original_key
            row.display_key = new_display_key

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


def _copy_photo_objects(
    storage: ObjectStorage,
    *,
    old_original_key: str,
    old_display_key: str,
    new_original_key: str,
    new_display_key: str,
) -> PendingPhotoMove | None:
    if (new_original_key, new_display_key) == (old_original_key, old_display_key):
        return None
    created_keys: list[str] = []
    try:
        storage.put(key=new_original_key, body=storage.read(old_original_key))
        created_keys.append(new_original_key)
        storage.put(key=new_display_key, body=storage.read(old_display_key))
        created_keys.append(new_display_key)
    except Exception:
        _delete_storage_keys(storage, created_keys)
        raise
    return PendingPhotoMove(
        new_keys=(new_original_key, new_display_key),
        old_keys=(old_original_key, old_display_key),
    )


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
            new_original_key, new_display_key = _photo_keys(
                photo_id=row.id,
                phase_name=None,
                place=row.place,
                original_extension=extension,
            )
            pending_move = _copy_photo_objects(
                storage,
                old_original_key=row.original_key,
                old_display_key=row.display_key,
                new_original_key=new_original_key,
                new_display_key=new_display_key,
            )
            if pending_move is not None:
                row.original_key = new_original_key
                row.display_key = new_display_key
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
            new_original_key, new_display_key = _photo_keys(
                photo_id=row.id,
                phase_name=new_phase_name,
                place=row.place,
                original_extension=extension,
            )
            pending_move = _copy_photo_objects(
                storage,
                old_original_key=row.original_key,
                old_display_key=row.display_key,
                new_original_key=new_original_key,
                new_display_key=new_display_key,
            )
            if pending_move is not None:
                row.original_key = new_original_key
                row.display_key = new_display_key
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
    """Delete a photo row and its stored objects."""
    log = logger.bind(photo_id=photo_id)
    row = await _load_photo_row(session, photo_id)
    original_key = row.original_key
    display_key = row.display_key
    await session.delete(row)
    await session.flush()
    storage.delete(original_key)
    storage.delete(display_key)
    log.info("delete_photo.deleted")
