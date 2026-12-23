from __future__ import annotations

import pytest

from settings import DATABASE_URL_ENV_KEYS, DEFAULT_SQLITE_URL, get_settings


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
    for key in DATABASE_URL_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    assert get_settings().database_url == DEFAULT_SQLITE_URL


def test_database_url_from_neon_database_url_database_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for key in DATABASE_URL_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv(
        "DATABASE_URL_DATABASE_URL",
        "postgresql://user:pass@neon.example.com:5432/neondb",
    )
    settings = get_settings()
    assert settings.database_url.startswith("postgresql://user:pass@neon.example.com")
    assert settings.database_backend == "postgresql"


def test_database_url_env_precedence_over_neon(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for key in DATABASE_URL_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("DATABASE_URL_DATABASE_URL", "postgresql://neon:5432/db")
    monkeypatch.setenv("DATABASE_URL", "postgresql://plain:5432/db")
    assert get_settings().database_url == "postgresql://plain:5432/db"


def test_postgres_scheme_accepted(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in DATABASE_URL_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgres://user:pass@db.example.com:5432/house")
    settings = get_settings()
    assert settings.is_postgres_database_url
    assert settings.normalized_postgres_database_url.startswith("postgresql+psycopg://")