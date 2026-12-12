from __future__ import annotations

import pytest
from pwdlib.hashers.argon2 import Argon2Hasher
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import models as db
from services.users import UsernameTakenError, create_user

_HASHER = Argon2Hasher()


async def test_create_user_stores_argon2_hash_not_plain_password(
    seed_session: AsyncSession,
) -> None:
    plain = "correct-horse"
    created = await create_user(seed_session, username="integration_user", password=plain)
    await seed_session.commit()

    row = (await seed_session.execute(select(db.User).where(db.User.id == created.id))).scalar_one()
    assert row.password_hash != plain
    assert _HASHER.verify(password=plain, hash=row.password_hash)
    assert created.username == "integration_user"
    assert created.id == row.id


async def test_create_user_duplicate_username_raises_username_taken(
    seed_session: AsyncSession,
) -> None:
    await create_user(seed_session, username="taken_name", password="password123")
    await seed_session.commit()

    with pytest.raises(UsernameTakenError, match="username already taken"):
        await create_user(seed_session, username="taken_name", password="password456")


async def test_create_user_rejects_short_password(seed_session: AsyncSession) -> None:
    with pytest.raises(ValueError, match="password must be at least 8 characters"):
        await create_user(seed_session, username="short_pw_user", password="1234567")
