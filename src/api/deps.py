from __future__ import annotations

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import AsyncSessionLocal


async def get_db_connection() -> AsyncGenerator[AsyncSession]:
    """Yield a session for reads and roll it back on close.

    This dependency does not commit. A handler that changes rows loses those
    changes when the request ends.
    """
    session = AsyncSessionLocal()
    try:
        yield session
    finally:
        await session.rollback()
        await session.close()


async def get_db_transaction() -> AsyncGenerator[AsyncSession]:
    """Yield one session and commit it after the handler returns.

    Any exception rolls back every flush from that request. The service layer
    still only flushes. This dependency is the commit boundary.
    """
    session = AsyncSessionLocal()
    try:
        yield session
        await session.commit()
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()
