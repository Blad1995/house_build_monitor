#!/usr/bin/env python3
"""Smoke-test photo storage: production uses Vercel Blob; local uses filesystem."""

from __future__ import annotations

import asyncio
import os
import sys
from collections.abc import AsyncGenerator
from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock, patch

from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tests"))

from api.app import app  # noqa: E402
from api.deps import (  # noqa: E402
    get_db_connection,
    get_db_transaction,
    get_object_storage,
    require_user,
)
from database.connection import enable_sqlite_foreign_keys  # noqa: E402
from database.models import Base  # noqa: E402
from services.blob_object_storage import VercelBlobObjectStorage  # noqa: E402
from services.object_storage import LocalFilesystemStorage  # noqa: E402
from settings import get_settings  # noqa: E402

_MEMORY_BLOB: dict[str, bytes] = {}


def _jpeg_bytes() -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (24, 16), color=(10, 20, 30)).save(buffer, format="JPEG")
    return buffer.getvalue()


def _install_memory_blob_sync() -> None:
    def put_blob(
        pathname: str,
        body: bytes | bytearray | memoryview,
        **_kwargs: object,
    ) -> MagicMock:
        _MEMORY_BLOB[pathname] = bytes(body)
        return MagicMock(pathname=pathname)

    def get_blob(url_or_pathname: str, **_kwargs: object) -> MagicMock:
        try:
            body = _MEMORY_BLOB[url_or_pathname]
        except KeyError as exc:
            from vercel.blob import errors as blob_errors

            raise blob_errors.BlobNotFoundError(url_or_pathname) from exc
        return MagicMock(body=body)

    def copy_blob(source: str, pathname: str, **_kwargs: object) -> MagicMock:
        _MEMORY_BLOB[pathname] = _MEMORY_BLOB[source]
        return MagicMock(pathname=pathname)

    def delete_blob(url_or_pathname: str, **_kwargs: object) -> None:
        _MEMORY_BLOB.pop(str(url_or_pathname), None)

    patch("services.blob_object_storage.put_blob", side_effect=put_blob).start()
    patch("services.blob_object_storage.get_blob", side_effect=get_blob).start()
    patch("services.blob_object_storage.copy_blob", side_effect=copy_blob).start()
    patch("services.blob_object_storage.delete_blob", side_effect=delete_blob).start()


async def _client_with_db() -> AsyncGenerator[tuple[AsyncClient, async_sessionmaker[AsyncSession]]]:
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    enable_sqlite_foreign_keys(engine.sync_engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(
        bind=engine,
        autoflush=False,
        expire_on_commit=False,
        class_=AsyncSession,
    )

    async def override_connection() -> AsyncGenerator[AsyncSession]:
        async with session_factory() as session:
            try:
                yield session
            finally:
                await session.rollback()

    async def override_transaction() -> AsyncGenerator[AsyncSession]:
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    async def _allow_access() -> None:
        return None

    app.dependency_overrides[get_db_connection] = override_connection
    app.dependency_overrides[get_db_transaction] = override_transaction
    app.dependency_overrides[require_user] = _allow_access
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, session_factory
    app.dependency_overrides.clear()
    await engine.dispose()


async def _proof_local(media_root: Path) -> None:
    print("== Local config (filesystem media root) ==")
    os.environ["HOUSE_BUILD_MONITOR_ENVIRONMENT"] = "local"
    os.environ.pop("HOUSE_BUILD_MONITOR_SESSION_SECRET", None)
    os.environ["HOUSE_BUILD_MONITOR_MEDIA_ROOT"] = str(media_root)
    get_settings.cache_clear()
    app.dependency_overrides[get_object_storage] = lambda: LocalFilesystemStorage(root=media_root)

    async for client, _ in _client_with_db():
        image = _jpeg_bytes()
        created = await client.post(
            "/photos",
            data={"name": "Local proof"},
            files={"file": ("proof.jpg", image, "image/jpeg")},
        )
        assert created.status_code == 201, created.text
        photo_id = created.json()["id"]
        display = await client.get(f"/photos/{photo_id}/display")
        assert display.status_code == 200
        display_files = list(media_root.glob(f"**/{photo_id}-display.jpg"))
        assert display_files, f"no display file for photo {photo_id} under {media_root}"
        on_disk = display_files[0]
        print("local: file on disk", on_disk)
        print("local: display bytes", len(display.content))

    app.dependency_overrides.pop(get_object_storage, None)


async def _proof_production_blob() -> None:
    print("== Production config (Vercel Blob backend, in-memory mock) ==")
    _MEMORY_BLOB.clear()
    _install_memory_blob_sync()
    os.environ["HOUSE_BUILD_MONITOR_ENVIRONMENT"] = "production"
    os.environ["HOUSE_BUILD_MONITOR_SESSION_SECRET"] = "proof-session-secret-min16"
    os.environ["BLOB_READ_WRITE_TOKEN"] = "proof-token-not-sent-to-network"
    get_settings.cache_clear()
    assert isinstance(get_object_storage(), VercelBlobObjectStorage)

    async for client, _ in _client_with_db():
        image = _jpeg_bytes()
        created = await client.post(
            "/photos",
            data={"name": "Blob proof"},
            files={"file": ("proof.jpg", image, "image/jpeg")},
        )
        assert created.status_code == 201, created.text
        photo_id = created.json()["id"]
        display = await client.get(f"/photos/{photo_id}/display")
        assert display.status_code == 200
        display_keys = [key for key in _MEMORY_BLOB if key.endswith(f"{photo_id}-display.jpg")]
        assert display_keys, f"blob store missing display object for photo {photo_id}"
        print("production: blob keys", len(_MEMORY_BLOB))
        print("production: display via /photos/{id}/display", len(display.content))


async def main() -> None:
    local_media = Path("/tmp/hbm-photo-proof-local")
    if local_media.exists():
        for path in sorted(local_media.rglob("*"), reverse=True):
            if path.is_file():
                path.unlink()
            elif path.is_dir():
                path.rmdir()
    local_media.mkdir(parents=True, exist_ok=True)

    await _proof_production_blob()
    await _proof_local(local_media)
    print("== OK ==")


if __name__ == "__main__":
    asyncio.run(main())