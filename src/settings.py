from __future__ import annotations

from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SQLITE_URL = "sqlite:///data/house.db"
_ASYNC_DRIVER_PREFIX = "sqlite+aiosqlite://"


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

    database_url: str = Field(default=DEFAULT_SQLITE_URL)
    api_host: str = Field(default="127.0.0.1")
    api_port: int = Field(default=8000, ge=1, le=65535)
    log_level: LogLevel = Field(default=LogLevel.INFO)
    environment: Environment = Field(default=Environment.LOCAL)
    session_secret: str = Field(default="")
    media_root: Path = Field(default=Path("data/media"))
    media_max_bytes: int = Field(default=25 * 1024 * 1024, ge=1)

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            msg = "database_url must not be empty"
            raise ValueError(msg)
        if not (stripped.startswith("sqlite:") or stripped.startswith("sqlite+aiosqlite:")):
            msg = f"unsupported database_url {stripped!r}; only SQLite URLs are supported"
            raise ValueError(msg)
        return stripped

    @model_validator(mode="after")
    def validate_session_secret_for_environment(self) -> Self:
        if self.environment is not Environment.LOCAL and len(self.session_secret) < 16:
            msg = "session_secret must be at least 16 characters when environment is not local"
            raise ValueError(msg)
        return self

    def sync_database_url(self) -> str:
        """Return the SQLAlchemy URL for sync tooling such as Alembic."""
        url = self.database_url
        if url.startswith(_ASYNC_DRIVER_PREFIX):
            return f"sqlite:///{url.removeprefix(_ASYNC_DRIVER_PREFIX)}"
        if url.startswith("sqlite+aiosqlite:"):
            return f"sqlite:{url.removeprefix('sqlite+aiosqlite:')}"
        return url

    def async_database_url(self) -> str:
        """Return the SQLAlchemy URL for the async application runtime."""
        url = self.database_url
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
