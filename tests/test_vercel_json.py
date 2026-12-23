from __future__ import annotations

import json
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[1]


def _entrypoint_source_file(entrypoint: str) -> Path:
    module, sep, _attr = entrypoint.partition(":")
    if not sep:
        return _REPO_ROOT / entrypoint
    return _REPO_ROOT / Path(*module.split(".")).with_suffix(".py")


def test_vercel_services_declare_frameworks() -> None:
    """Each service must set framework so Vercel does not auto-detect conflicting presets."""
    services = _load_services()
    assert services["web"]["framework"] == "nextjs"
    assert services["api"]["framework"] == "fastapi"


def test_api_service_entrypoint_file_exists() -> None:
    """Vercel resolves module entrypoints to a .py path relative to the service root."""
    services = _load_services()
    entrypoint = services["api"]["entrypoint"]
    source = _entrypoint_source_file(entrypoint)
    assert source.is_file(), f"missing FastAPI entrypoint file: {source}"


def test_vercel_build_script_requires_postgres_on_platform() -> None:
    """API service build must not run Alembic blindly when DATABASE_URL is unset on Vercel."""
    import tomllib

    pyproject = tomllib.loads((_REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    build = pyproject["tool"]["vercel"]["scripts"]["build"]
    assert "vercel_api_build" in build


def _load_services() -> dict:
    config_path = _REPO_ROOT / "vercel.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    return config["services"]