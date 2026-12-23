from __future__ import annotations

import pytest

from settings import DEFAULT_SQLITE_URL, get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_database_url_from_database_url_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_DATABASE_URL", raising=False)
    monkeypatch.setenv(
        "DATABASE_URL",
        "postgresql://user:pass@db.example.com:5432/house",
    )
    settings = get_settings()
    assert settings.is_postgres_database_url
    assert settings.async_database_url().startswith("postgresql+psycopg_async://")


def test_house_build_monitor_database_url_takes_precedence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://ignored:5432/db")
    monkeypatch.setenv(
        "HOUSE_BUILD_MONITOR_DATABASE_URL",
        "sqlite+aiosqlite:///tmp/pref.sqlite",
    )
    settings = get_settings()
    assert settings.database_url == "sqlite+aiosqlite:///tmp/pref.sqlite"


def test_default_database_url_without_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert get_settings().database_url == DEFAULT_SQLITE_URL