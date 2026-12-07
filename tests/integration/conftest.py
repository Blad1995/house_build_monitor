from __future__ import annotations

from collections.abc import AsyncGenerator

import pytest
from db_guard import assert_safe_test_database
from factories import InvoiceFactory, InvoiceLineFactory
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from api.app import app
from api.deps import get_db_connection, get_db_transaction
from database.models import Base

_TEST_DATABASE_URL = "sqlite+aiosqlite://"


@pytest.fixture()
async def db_engine():
    """In-memory async SQLite engine, reset before each test."""
    engine = create_async_engine(
        _TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    assert_safe_test_database(_TEST_DATABASE_URL, engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture()
async def client(db_engine) -> AsyncGenerator[AsyncClient]:
    """HTTP client with async database dependencies bound to the test engine."""
    session_factory = async_sessionmaker(
        bind=db_engine,
        autoflush=False,
        expire_on_commit=False,
        class_=AsyncSession,
    )

    async def override_connection() -> AsyncGenerator[AsyncSession]:
        session = session_factory()
        try:
            yield session
        finally:
            await session.rollback()
            await session.close()

    async def override_transaction() -> AsyncGenerator[AsyncSession]:
        session = session_factory()
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

    app.dependency_overrides[get_db_connection] = override_connection
    app.dependency_overrides[get_db_transaction] = override_transaction
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
async def seed_session(db_engine) -> AsyncGenerator[AsyncSession]:
    """Session for Polyfactory rows; the test commits before HTTP calls."""
    session_factory = async_sessionmaker(
        bind=db_engine,
        autoflush=False,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    session = session_factory()
    InvoiceFactory.__async_session__ = session
    InvoiceLineFactory.__async_session__ = session
    yield session
    await session.close()
    InvoiceFactory.__async_session__ = None
    InvoiceLineFactory.__async_session__ = None
