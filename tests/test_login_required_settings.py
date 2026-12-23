from __future__ import annotations

import pytest

from settings import Environment, get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache() -> None:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_login_required_in_sandbox_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "sandbox")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", "x" * 16)
    assert get_settings().login_required_for_requests() is True


def test_login_not_required_locally(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "local")
    assert get_settings().login_required_for_requests() is False


def test_login_not_required_when_app_login_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "production")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", "x" * 16)
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN", "true")
    assert get_settings().login_required_for_requests() is False


def test_disable_app_login_does_not_change_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "production")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", "x" * 16)
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN", "true")
    assert get_settings().environment is Environment.PRODUCTION