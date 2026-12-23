from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

_REPO_ROOT = Path(__file__).resolve().parents[1]
_APP_SOURCE = _REPO_ROOT / "src" / "api" / "app.py"


def _load_app_like_vercel() -> object:
    """Load the FastAPI app from its source file with repo root on sys.path only."""
    repo = str(_REPO_ROOT)
    original = list(sys.path)
    try:
        sys.path = [p for p in original if p != str(_REPO_ROOT / "src")]
        if repo not in sys.path:
            sys.path.insert(0, repo)
        spec = importlib.util.spec_from_file_location("src.api.app", _APP_SOURCE)
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.app
    finally:
        sys.path = original


def test_vercel_entrypoint_import_without_src_on_path() -> None:
    """Vercel loads src/api/app.py with the repository root cwd, not src on PYTHONPATH."""
    app = _load_app_like_vercel()
    assert app.title == "House build monitor"


@pytest.mark.asyncio
async def test_health_via_vercel_style_import() -> None:
    app = _load_app_like_vercel()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}