from __future__ import annotations

from collections.abc import AsyncGenerator

from fastapi import HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import session_manager
from services.blob_object_storage import VercelBlobObjectStorage
from services.object_storage import LocalFilesystemStorage, ObjectStorage
from services.sessions import SESSION_COOKIE, read_session_user_id
from settings import Environment, get_settings


def get_object_storage() -> ObjectStorage:
    settings = get_settings()
    if settings.environment is Environment.PRODUCTION:
        return VercelBlobObjectStorage()
    return LocalFilesystemStorage(root=settings.media_root)


async def require_user(request: Request) -> None:
    if not get_settings().login_required_for_requests():
        return
    user_id = read_session_user_id(request.cookies.get(SESSION_COOKIE))
    if user_id is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Login required")


async def get_db_connection() -> AsyncGenerator[AsyncSession]:
    """Yield a session for reads and roll it back on close.

    This dependency does not commit. A handler that changes rows loses those
    changes when the request ends.
    """
    if session_manager.session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    async with session_manager.session_factory() as session:
        try:
            yield session
        finally:
            await session.rollback()


async def get_db_transaction() -> AsyncGenerator[AsyncSession]:
    """Yield one session and commit it after the handler returns.

    Any exception rolls back every flush from that request. The service layer
    still only flushes. This dependency is the commit boundary.
    """
    if session_manager.session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    async with session_manager.session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
