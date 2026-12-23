from __future__ import annotations

from collections.abc import AsyncGenerator

import pytest
from db_guard import assert_safe_test_database
from factories import InvoiceFactory, InvoiceLineFactory, SupplierFactory
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from api.app import app
from api.deps import get_db_connection, get_db_transaction
from database.connection import enable_sqlite_foreign_keys, session_manager
from database.models import Base
from logging_setup import configure_logging
from settings import DEFAULT_SQLITE_URL, LogLevel, Settings

configure_logging(Settings(log_level=LogLevel.WARNING))

_TEST_DATABASE_URL = "sqlite+aiosqlite://"


def test_guard_refuses_production_database() -> None:
    """Refuse production URLs and the application async engine in this suite."""
    with pytest.raises(RuntimeError, match="refusing to use the production database in tests"):
        assert_safe_test_database(DEFAULT_SQLITE_URL, session_manager.engine)
    with pytest.raises(RuntimeError, match="refusing to use the production database in tests"):
        assert_safe_test_database("sqlite+aiosqlite://", session_manager.engine)


def pytest_sessionstart(session: pytest.Session) -> None:
    """Run database safety checks before any integration test executes."""
    _ = session
    test_guard_refuses_production_database()


@pytest.fixture()
async def db_engine():
    """In-memory async SQLite engine, reset before each test."""
    engine = create_async_engine(
        _TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    enable_sqlite_foreign_keys(engine.sync_engine)
    assert_safe_test_database(_TEST_DATABASE_URL, engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _client_for_engine(engine) -> AsyncGenerator[AsyncClient]:
    """Bind FastAPI DB dependencies to ``engine`` and yield an HTTP client."""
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

    app.dependency_overrides[get_db_connection] = override_connection
    app.dependency_overrides[get_db_transaction] = override_transaction
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
async def empty_schema_engine():
    """In-memory async SQLite engine with no tables created."""
    engine = create_async_engine(
        _TEST_DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    enable_sqlite_foreign_keys(engine.sync_engine)
    assert_safe_test_database(_TEST_DATABASE_URL, engine)
    yield engine
    await engine.dispose()


@pytest.fixture()
async def client(db_engine) -> AsyncGenerator[AsyncClient]:
    """HTTP client with async database dependencies bound to the test engine."""
    async for test_client in _client_for_engine(db_engine):
        yield test_client


@pytest.fixture()
async def empty_schema_client(empty_schema_engine) -> AsyncGenerator[AsyncClient]:
    """HTTP client bound to an in-memory engine that has no schema."""
    async for test_client in _client_for_engine(empty_schema_engine):
        yield test_client


@pytest.fixture()
async def seed_session(db_engine) -> AsyncGenerator[AsyncSession]:
    """Session for Polyfactory rows; the test commits before HTTP calls."""
    session_factory = async_sessionmaker(
        bind=db_engine,
        autoflush=False,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    async with session_factory() as session:
        InvoiceFactory.__async_session__ = session
        InvoiceLineFactory.__async_session__ = session
        SupplierFactory.__async_session__ = session
        yield session
    InvoiceFactory.__async_session__ = None
    InvoiceLineFactory.__async_session__ = None
    SupplierFactory.__async_session__ = None
