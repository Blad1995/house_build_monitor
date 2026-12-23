from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[1]
_BUILD_SCRIPT = _REPO_ROOT / "scripts" / "vercel_api_build.py"


def _run_build(extra_env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    import os

    env = {k: v for k, v in os.environ.items()}
    env.update(extra_env)
    return subprocess.run(
        [sys.executable, str(_BUILD_SCRIPT)],
        cwd=_REPO_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def _clear_database_env(extra: dict[str, str]) -> dict[str, str]:
    from settings import DATABASE_URL_ENV_KEYS

    cleared = dict(extra)
    for key in DATABASE_URL_ENV_KEYS:
        cleared.setdefault(key, "")
    return cleared


def test_vercel_production_build_refuses_without_database_url() -> None:
    result = _run_build(
        _clear_database_env(
            {
                "VERCEL": "1",
                "VERCEL_ENV": "production",
            }
        )
    )
    assert result.returncode == 1
    assert "production" in result.stderr
    assert "DATABASE_URL" in result.stderr


def test_vercel_production_build_refuses_sqlite() -> None:
    result = _run_build(
        {
            "VERCEL": "1",
            "VERCEL_ENV": "production",
            "DATABASE_URL": "sqlite:///data/house.db",
        }
    )
    assert result.returncode == 1
    assert "SQLite" in result.stderr


def test_vercel_preview_build_skips_migrations_without_database_url() -> None:
    result = _run_build(
        _clear_database_env(
            {
                "VERCEL": "1",
                "VERCEL_ENV": "preview",
            }
        )
    )
    assert result.returncode == 0
    assert "skipping Alembic" in result.stderr


def _import_vercel_build():
    import importlib.util

    spec = importlib.util.spec_from_file_location("vercel_api_build", _BUILD_SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_vercel_production_build_accepts_neon_database_url_database_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    vercel_api_build = _import_vercel_build()

    calls: list[list[str]] = []

    def _fake_run(cmd: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        calls.append(cmd)
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(vercel_api_build.subprocess, "run", _fake_run)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    for key in (
        "HOUSE_BUILD_MONITOR_DATABASE_URL",
        "DATABASE_URL",
        "DATABASE_URL_POSTGRES_URL",
    ):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv(
        "DATABASE_URL_DATABASE_URL",
        "postgresql://user:pass@127.0.0.1:5432/house",
    )
    vercel_api_build.main()
    assert calls == [[sys.executable, "-m", "alembic", "upgrade", "head"]]


def test_vercel_preview_build_runs_alembic_when_postgres_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    vercel_api_build = _import_vercel_build()

    calls: list[list[str]] = []

    def _fake_run(cmd: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        calls.append(cmd)
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr(vercel_api_build.subprocess, "run", _fake_run)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "preview")
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_DATABASE_URL", raising=False)
    monkeypatch.setenv(
        "DATABASE_URL",
        "postgresql://user:pass@127.0.0.1:5432/house",
    )
    vercel_api_build.main()
    assert calls == [[sys.executable, "-m", "alembic", "upgrade", "head"]]