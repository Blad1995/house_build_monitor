from __future__ import annotations

import pytest
from httpx import AsyncClient
from itsdangerous.timed import time as timed_time
from sqlalchemy.ext.asyncio import AsyncSession

from services.sessions import issue_session, read_session_user_id
from services.users import create_user
from settings import get_settings

_SANDBOX_SESSION_SECRET = "integration-test-session-secret"


@pytest.fixture()
def sandbox_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    """Load sandbox settings with a test session secret, then restore local."""
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "sandbox")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", _SANDBOX_SESSION_SECRET)
    get_settings.cache_clear()
    yield
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", raising=False)
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", raising=False)
    get_settings.cache_clear()


async def test_login_valid_credentials_returns_session_cookie(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    password = "valid-password"
    await create_user(seed_session, username="login_user", password=password)
    await seed_session.commit()

    response = await client.post(
        "/auth/login",
        json={"username": "login_user", "password": password},
    )

    assert response.status_code == 200
    assert response.json() == {"required": True, "username": "login_user"}
    set_cookie = response.headers.get("set-cookie", "")
    assert "session=" in set_cookie
    assert "Max-Age=3600" in set_cookie
    assert "HttpOnly" in set_cookie


async def test_login_wrong_password_returns_401_without_session_cookie(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await create_user(seed_session, username="login_user", password="valid-password")
    await seed_session.commit()

    response = await client.post(
        "/auth/login",
        json={"username": "login_user", "password": "wrong-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"
    assert "set-cookie" not in {name.lower() for name, _ in response.headers.items()}


async def test_logout_deletes_session_cookie(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    password = "valid-password"
    await create_user(seed_session, username="logout_user", password=password)
    await seed_session.commit()

    login = await client.post(
        "/auth/login",
        json={"username": "logout_user", "password": password},
    )
    assert login.status_code == 200
    assert client.cookies.get("session")

    logout = await client.post("/auth/logout")
    assert logout.status_code == 204
    set_cookie = logout.headers.get("set-cookie", "")
    assert "session=" in set_cookie
    assert "max-age=0" in set_cookie.lower()
    assert client.cookies.get("session") is None


def test_expired_session_token_returns_none(
    sandbox_settings: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    real_time = timed_time.time
    token = issue_session(user_id=1)
    monkeypatch.setattr(timed_time, "time", lambda: real_time() + 3700)

    assert read_session_user_id(token) is None


async def test_list_invoices_without_cookie_returns_401_in_sandbox(
    client: AsyncClient,
    sandbox_settings: None,
) -> None:
    response = await client.get("/invoices")
    assert response.status_code == 401
    assert response.json()["detail"] == "Login required"


async def test_list_invoices_with_login_cookie_returns_200_in_sandbox(
    client: AsyncClient,
    seed_session: AsyncSession,
    sandbox_settings: None,
) -> None:
    password = "invoice-access-password"
    await create_user(seed_session, username="invoice_user", password=password)
    await seed_session.commit()

    login = await client.post(
        "/auth/login",
        json={"username": "invoice_user", "password": password},
    )
    assert login.status_code == 200
    assert client.cookies.get("session")

    response = await client.get("/invoices")
    assert response.status_code == 200
    assert response.json() == []


async def test_list_invoices_with_expired_cookie_returns_401_in_sandbox(
    client: AsyncClient,
    seed_session: AsyncSession,
    sandbox_settings: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    password = "expired-session-password"
    await create_user(seed_session, username="expired_user", password=password)
    await seed_session.commit()

    login = await client.post(
        "/auth/login",
        json={"username": "expired_user", "password": password},
    )
    assert login.status_code == 200
    assert client.cookies.get("session")

    real_time = timed_time.time
    monkeypatch.setattr(timed_time, "time", lambda: real_time() + 3700)

    response = await client.get("/invoices")
    assert response.status_code == 401
    assert response.json()["detail"] == "Login required"


async def test_health_without_cookie_returns_200_in_sandbox(
    client: AsyncClient,
    sandbox_settings: None,
) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_list_invoices_without_cookie_returns_200_in_local(
    client: AsyncClient,
) -> None:
    response = await client.get("/invoices")
    assert response.status_code == 200
    assert response.json() == []


@pytest.fixture()
def production_app_login_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_ENVIRONMENT", "production")
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_SESSION_SECRET", _SANDBOX_SESSION_SECRET)
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN", "true")
    get_settings.cache_clear()
    yield
    monkeypatch.delenv("HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN", raising=False)
    get_settings.cache_clear()


async def test_session_not_required_when_app_login_disabled(
    client: AsyncClient,
    production_app_login_disabled: None,
) -> None:
    response = await client.get("/auth/session")
    assert response.status_code == 200
    assert response.json() == {"required": False, "username": None}


async def test_protected_api_allows_anonymous_when_app_login_disabled(
    client: AsyncClient,
    production_app_login_disabled: None,
) -> None:
    response = await client.get("/invoices")
    assert response.status_code == 200
    assert response.json() == []
