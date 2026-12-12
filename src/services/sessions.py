from __future__ import annotations

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pwdlib.hashers.argon2 import Argon2Hasher
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import user_from_row
from models import User
from settings import get_settings

SESSION_MAX_AGE_SECONDS = 3600
SESSION_COOKIE = "session"
_SESSION_SALT = "house-build-monitor-session"
_PASSWORD_HASHER = Argon2Hasher()


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(get_settings().session_secret, salt=_SESSION_SALT)


def issue_session(user_id: int) -> str:
    """Return a signed session token for the user."""
    return _serializer().dumps({"user_id": user_id})


def read_session_user_id(token: str | None) -> int | None:
    """Parse a session token and return the user id when it is valid and fresh."""
    if token is None:
        return None
    try:
        payload = _serializer().loads(token, max_age=SESSION_MAX_AGE_SECONDS)
    except SignatureExpired, BadSignature:
        return None
    user_id = payload.get("user_id")
    if not isinstance(user_id, int):
        return None
    return user_id


async def authenticate(session: AsyncSession, username: str, password: str) -> User | None:
    """Return the account when the username and password match a stored hash."""
    result = await session.execute(select(db.User).where(db.User.username == username))
    row = result.scalar_one_or_none()
    if row is None:
        return None
    if not _PASSWORD_HASHER.verify(password=password, hash=row.password_hash):
        return None
    return user_from_row(row)


async def get_user_by_id(session: AsyncSession, user_id: int) -> User | None:
    """Load a login account by primary key."""
    result = await session.execute(select(db.User).where(db.User.id == user_id))
    row = result.scalar_one_or_none()
    if row is None:
        return None
    return user_from_row(row)
