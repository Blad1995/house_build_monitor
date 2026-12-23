from __future__ import annotations

import os
from collections.abc import Mapping
from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import ClassVar, Self

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SQLITE_URL = "sqlite:///data/house.db"
_ASYNC_DRIVER_PREFIX = "sqlite+aiosqlite://"
_PSYCOPG_DRIVER = "postgresql+psycopg"

# Precedence: explicit app URL, Vercel `DATABASE_URL`, then Neon integration vars.
DATABASE_URL_ENV_KEYS: tuple[str, ...] = (
    "HOUSE_BUILD_MONITOR_DATABASE_URL",
    "DATABASE_URL",
    "DATABASE_URL_DATABASE_URL",
    "DATABASE_URL_POSTGRES_URL",
)


def resolve_database_url_from_environ(
    environ: Mapping[str, str] | None = None,
) -> str | None:
    """Return the first non-empty database URL from known environment variable names."""
    source = os.environ if environ is None else environ
    for key in DATABASE_URL_ENV_KEYS:
        value = source.get(key, "").strip()
        if value:
            return value
    return None


class Environment(StrEnum):
    LOCAL = "local"
    SANDBOX = "sandbox"
    PRODUCTION = "production"


class LogLevel(StrEnum):
    TRACE = "TRACE"
    DEBUG = "DEBUG"
    INFO = "INFO"
    SUCCESS = "SUCCESS"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and optional `.env`."""

    model_config = SettingsConfigDict(
        env_prefix="HOUSE_BUILD_MONITOR_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    POSTGRES_SCHEME_PREFIXES: ClassVar[tuple[str, ...]] = (
        "postgresql://",
        "postgresql+psycopg://",
        "postgresql+asyncpg://",
        "postgres://",
    )

    database_url: str = Field(
        default=DEFAULT_SQLITE_URL,
        validation_alias=AliasChoices(*DATABASE_URL_ENV_KEYS),
    )
    api_host: str = Field(default="127.0.0.1")
    api_port: int = Field(default=8000, ge=1, le=65535)
    log_level: LogLevel = Field(default=LogLevel.INFO)
    environment: Environment = Field(default=Environment.LOCAL)
    session_secret: str = Field(default="")
    media_root: Path = Field(default=Path("data/media"))
    media_max_bytes: int = Field(default=25 * 1024 * 1024, ge=1)
    disable_app_login: bool = Field(default=False)

    def login_required_for_requests(self) -> bool:
        """Whether API routes and the UI should enforce the built-in login flow."""
        return self.environment is not Environment.LOCAL and not self.disable_app_login

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            msg = "database_url must not be empty"
            raise ValueError(msg)
        sqlite = stripped.startswith("sqlite:") or stripped.startswith("sqlite+aiosqlite:")
        postgres = any(stripped.startswith(prefix) for prefix in cls.POSTGRES_SCHEME_PREFIXES)
        if sqlite or postgres:
            return stripped
        msg = (
            f"unsupported database_url {stripped!r}; "
            "use sqlite://, sqlite+aiosqlite://, postgres://, postgresql://, "
            "postgresql+psycopg://, or postgresql+asyncpg://"
        )
        raise ValueError(msg)

    @model_validator(mode="after")
    def validate_session_secret_for_environment(self) -> Self:
        if self.environment is not Environment.LOCAL and len(self.session_secret) < 16:
            msg = "session_secret must be at least 16 characters when environment is not local"
            raise ValueError(msg)
        return self

    @property
    def is_sqlite_database_url(self) -> bool:
        url = self.database_url
        return url.startswith("sqlite:") or url.startswith("sqlite+aiosqlite:")

    @property
    def is_postgres_database_url(self) -> bool:
        return any(self.database_url.startswith(prefix) for prefix in self.POSTGRES_SCHEME_PREFIXES)

    @property
    def normalized_postgres_database_url(self) -> str:
        """Rewrite the configured Postgres URL to postgresql+psycopg for a single driver."""
        url = self.database_url
        if url.startswith("postgresql+psycopg://"):
            return url
        if url.startswith("postgresql+asyncpg://"):
            return f"{_PSYCOPG_DRIVER}://{url.removeprefix('postgresql+asyncpg://')}"
        if url.startswith("postgresql://"):
            return f"{_PSYCOPG_DRIVER}://{url.removeprefix('postgresql://')}"
        if url.startswith("postgres://"):
            return f"{_PSYCOPG_DRIVER}://{url.removeprefix('postgres://')}"
        msg = f"unsupported PostgreSQL database URL: {url!r}"
        raise ValueError(msg)

    @property
    def database_backend(self) -> str:
        """Return ``sqlite`` or ``postgresql`` for the configured URL."""
        if self.is_sqlite_database_url:
            return "sqlite"
        if self.is_postgres_database_url:
            return "postgresql"
        msg = f"unsupported database URL: {self.database_url!r}"
        raise ValueError(msg)

    def sync_database_url(self) -> str:
        """Return the SQLAlchemy URL for sync tooling such as Alembic."""
        url = self.database_url
        if self.is_postgres_database_url:
            return self.normalized_postgres_database_url
        if url.startswith(_ASYNC_DRIVER_PREFIX):
            return f"sqlite:///{url.removeprefix(_ASYNC_DRIVER_PREFIX)}"
        if url.startswith("sqlite+aiosqlite:"):
            return f"sqlite:{url.removeprefix('sqlite+aiosqlite:')}"
        return url

    def async_database_url(self) -> str:
        """Return the SQLAlchemy URL for the async application runtime."""
        url = self.database_url
        if self.is_postgres_database_url:
            normalized = self.normalized_postgres_database_url
            return normalized.replace("postgresql+psycopg://", "postgresql+psycopg_async://", 1)
        if url.startswith(_ASYNC_DRIVER_PREFIX):
            return url
        if url == "sqlite://":
            return f"{_ASYNC_DRIVER_PREFIX}/:memory:"
        if url.startswith("sqlite:///"):
            return f"{_ASYNC_DRIVER_PREFIX}/{url.removeprefix('sqlite:///')}"
        if url.startswith("sqlite://"):
            return f"{_ASYNC_DRIVER_PREFIX}{url.removeprefix('sqlite:')}"
        msg = f"unsupported database URL for async engine: {url!r}"
        raise ValueError(msg)


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings instance."""
    return Settings()
