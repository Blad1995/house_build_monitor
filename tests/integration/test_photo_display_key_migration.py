from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from db_guard import assert_safe_test_database
from sqlalchemy import create_engine, inspect, text

from database.schema import resolve_alembic_ini
from settings import get_settings

_PARENT_REVISION = "c3d4e5f6a7b8"
_DROP_DISPLAY_KEY_REVISION = "e4f5a6b7c8d9"


def _alembic_config() -> Config:
    return Config(str(resolve_alembic_ini()))


def test_alembic_upgrade_drops_display_key_column(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db_path = tmp_path / "migration.db"
    db_url = f"sqlite:///{db_path.resolve()}"
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_DATABASE_URL", db_url)
    get_settings.cache_clear()

    engine = create_engine(db_url)
    try:
        assert_safe_test_database(db_url, engine)

        command.upgrade(_alembic_config(), _PARENT_REVISION)
        with engine.begin() as connection:
            columns = {column["name"] for column in inspect(connection).get_columns("photos")}
            assert "display_key" in columns

        command.upgrade(_alembic_config(), _DROP_DISPLAY_KEY_REVISION)
        with engine.begin() as connection:
            columns = {column["name"] for column in inspect(connection).get_columns("photos")}
            assert "display_key" not in columns
            assert "original_key" in columns
            version = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            assert version == _DROP_DISPLAY_KEY_REVISION
    finally:
        engine.dispose()
        get_settings.cache_clear()
