from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction
from api.schemas import LoginRequest, SessionResponse
from services.sessions import (
    SESSION_COOKIE,
    SESSION_MAX_AGE_SECONDS,
    authenticate,
    get_user_by_id,
    issue_session,
    read_session_user_id,
)
from services.users import users_exist
from settings import Environment, get_settings

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=SessionResponse)
async def post_login(
    body: LoginRequest,
    response: Response,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SessionResponse:
    """Create a one-hour session cookie after a successful password check."""
    user = await authenticate(session, username=body.username, password=body.password)
    if user is None:
        logger.info("login.failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    log = logger.bind(user_id=user.id)
    token = issue_session(user_id=user.id)
    settings = get_settings()
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        samesite="lax",
        path="/",
        max_age=SESSION_MAX_AGE_SECONDS,
        secure=settings.environment is Environment.PRODUCTION,
    )
    log.info("login.succeeded")
    return SessionResponse(required=True, username=user.username, has_users=True)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def post_logout(response: Response) -> None:
    """Clear the session cookie."""
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        samesite="lax",
        secure=get_settings().environment is Environment.PRODUCTION,
    )


@router.get("/session", response_model=SessionResponse)
async def get_session(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> SessionResponse:
    """Report whether login is required and who is signed in."""
    settings = get_settings()
    accounts_exist = await users_exist(session)
    if settings.environment is Environment.LOCAL:
        return SessionResponse(
            required=False,
            username=None,
            has_users=accounts_exist,
        )

    user_id = read_session_user_id(request.cookies.get(SESSION_COOKIE))
    if user_id is None:
        return SessionResponse(
            required=True,
            username=None,
            has_users=accounts_exist,
        )

    user = await get_user_by_id(session, user_id=user_id)
    if user is None:
        return SessionResponse(
            required=True,
            username=None,
            has_users=accounts_exist,
        )
    return SessionResponse(
        required=True,
        username=user.username,
        has_users=accounts_exist,
    )
