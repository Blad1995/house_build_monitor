from __future__ import annotations

from loguru import logger
from pwdlib.hashers.argon2 import Argon2Hasher
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from database.converter import user_from_row
from models import User

_PASSWORD_HASHER = Argon2Hasher()
_MAX_USERNAME_LENGTH = 64
_MIN_PASSWORD_LENGTH = 8


class UsernameTakenError(Exception):
    """Another account already uses this username."""


def _is_username_unique_violation(exc: IntegrityError) -> bool:
    message = str(exc.orig) if exc.orig is not None else str(exc)
    return "uq_users_username" in message or "users.username" in message


async def users_exist(session: AsyncSession) -> bool:
    """Return whether at least one login account is stored."""
    result = await session.execute(select(db.User.id).limit(1))
    return result.first() is not None


async def create_user(session: AsyncSession, username: str, password: str) -> User:
    """Insert a login account with an Argon2 password hash.

    Parameters
    ----------
    session
        Active database session; the caller commits the transaction.
    username
        Login name; leading and trailing whitespace are removed.
    password
        Plain password; only the hash is stored.

    Returns
    -------
    User
        The persisted account without password material.

    Raises
    ------
    ValueError
        When the username or password fails validation.
    UsernameTakenError
        When the username is already in use.

    """
    name = username.strip()
    if not name:
        raise ValueError("username must not be blank")
    if len(name) > _MAX_USERNAME_LENGTH:
        raise ValueError(f"username must be at most {_MAX_USERNAME_LENGTH} characters")
    if len(password) < _MIN_PASSWORD_LENGTH:
        raise ValueError(f"password must be at least {_MIN_PASSWORD_LENGTH} characters")

    password_hash = _PASSWORD_HASHER.hash(password)
    row = db.User(username=name, password_hash=password_hash)
    session.add(row)
    try:
        await session.flush()
    except IntegrityError as exc:
        if not _is_username_unique_violation(exc):
            raise
        logger.info("user_create.duplicate")
        raise UsernameTakenError("username already taken") from None

    saved = user_from_row(row)
    logger.bind(user_id=saved.id).info("user_create.created")
    return saved
