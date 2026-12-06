import os
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

DEFAULT_SQLITE_URL = "sqlite:///data/house.db"
ENV_DATABASE_URL = "HOUSE_BUILD_MONITOR_DATABASE_URL"


def database_url() -> str:
    return os.environ.get(ENV_DATABASE_URL, DEFAULT_SQLITE_URL)


def _ensure_sqlite_parent(url: str) -> None:
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        return
    db_path = Path(url.removeprefix(prefix))
    if db_path.parent.parts:
        db_path.parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(url: str | None = None) -> Engine:
    resolved = url or database_url()
    _ensure_sqlite_parent(resolved)
    connect_args: dict[str, bool] = {}
    if resolved.startswith("sqlite:"):
        connect_args["check_same_thread"] = False
    return create_engine(resolved, connect_args=connect_args)


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session)


def get_session() -> Generator[Session]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
