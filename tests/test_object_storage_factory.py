from __future__ import annotations

from pathlib import Path

import pytest

from api.deps import get_object_storage
from services.blob_object_storage import VercelBlobObjectStorage
from services.object_storage import LocalFilesystemStorage
from settings import get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_local_environment_uses_filesystem(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    media = tmp_path / "media"
    media.mkdir()
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "local")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_MEDIA_ROOT", str(media))
    get_settings.cache_clear()
    storage = get_object_storage()
    assert isinstance(storage, LocalFilesystemStorage)


def test_production_environment_uses_vercel_blob(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "production")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", "integration-test-session-secret")
    get_settings.cache_clear()
    storage = get_object_storage()
    assert isinstance(storage, VercelBlobObjectStorage)