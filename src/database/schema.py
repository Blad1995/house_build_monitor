from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config

SCHEMA_NOT_READY_DETAIL = "Database schema is not ready"


def resolve_alembic_ini() -> Path:
    """Locate ``alembic.ini`` for ``uv run`` from the repo root or an installed layout.

    Returns
    -------
    Path
        Existing ini file path.

    Raises
    ------
    FileNotFoundError
        If no ``alembic.ini`` is found from cwd or ancestors of this module.
    """
    cwd_ini = Path.cwd() / "alembic.ini"
    if cwd_ini.is_file():
        return cwd_ini

    module_path = Path(__file__).resolve()
    for parent in module_path.parents:
        candidate = parent / "alembic.ini"
        if candidate.is_file():
            return candidate

    raise FileNotFoundError(
        "alembic.ini not found; run commands from the repository root or set cwd accordingly."
    )


def upgrade_schema() -> None:
    """Apply Alembic migrations through ``head`` on the configured database."""
    ini_path = resolve_alembic_ini()
    cfg = Config(str(ini_path))
    command.upgrade(cfg, "head")


def is_missing_table_error(exc: BaseException) -> bool:
    """Return whether ``exc`` indicates a missing table or relation.

    Parameters
    ----------
    exc
        SQLAlchemy or DBAPI exception from a failed query.

    Returns
    -------
    bool
        ``True`` for SQLite ``no such table`` or Postgres ``does not exist`` messages.
    """
    origin = getattr(exc, "orig", exc)
    message = str(origin).lower()
    return "no such table" in message or "does not exist" in message
