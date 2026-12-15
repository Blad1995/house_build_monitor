from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, require_user
from api.schemas import MortgageDetailResponse, MortgageResponse
from models.mortgage import (
    DrawdownUpdate,
    MortgageUpdate,
    NewDrawdown,
    NewMortgage,
    NewMortgagePayment,
    NewRatePeriod,
    RatePeriodUpdate,
)
from services.mortgages import (
    DrawdownExceedsContractError,
    DrawdownNotFoundError,
    InvalidMortgageDatesError,
    InvalidRatePeriodsError,
    MortgageNotFoundError,
    PaymentMarkNotFoundError,
    RatePeriodNotFoundError,
    UnknownScheduleDateError,
    add_drawdown,
    add_rate_period,
    clear_payment_paid,
    create_mortgage,
    delete_drawdown,
    delete_mortgage,
    delete_rate_period,
    get_mortgage,
    list_mortgages,
    mark_payment_paid,
    update_drawdown,
    update_mortgage,
    update_rate_period,
)

router = APIRouter(
    prefix="/mortgages",
    tags=["mortgages"],
    dependencies=[Depends(require_user)],
)


def _raise_mortgage_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(
        exc,
        (
            MortgageNotFoundError,
            DrawdownNotFoundError,
            PaymentMarkNotFoundError,
            RatePeriodNotFoundError,
        ),
    ):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, DrawdownExceedsContractError):
        log.warning(f"{event_prefix}.drawdown_exceeds_contract")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(
        exc,
        (InvalidMortgageDatesError, InvalidRatePeriodsError, UnknownScheduleDateError),
    ):
        log.warning(f"{event_prefix}.invalid_dates")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    raise exc


@router.post("", status_code=status.HTTP_201_CREATED, response_model=MortgageDetailResponse)
async def post_mortgage(
    data: NewMortgage,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Create a mortgage contract."""
    detail = await create_mortgage(session, data)
    return MortgageDetailResponse.from_detail(detail)


@router.get("", response_model=list[MortgageResponse])
async def get_mortgage_list(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> list[MortgageResponse]:
    """List mortgages with summary figures; schedule rows are omitted."""
    rows = await list_mortgages(session)
    return [MortgageResponse.from_detail(detail) for detail in rows]


@router.get("/{mortgage_id}", response_model=MortgageDetailResponse)
async def get_mortgage_by_id(
    mortgage_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> MortgageDetailResponse:
    """Return one mortgage with drawdowns, schedule, and summary."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await get_mortgage(session, mortgage_id)
    except MortgageNotFoundError as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="get_mortgage")
    return MortgageDetailResponse.from_detail(detail)


@router.patch("/{mortgage_id}", response_model=MortgageDetailResponse)
async def patch_mortgage(
    mortgage_id: int,
    data: MortgageUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Update fields on an existing mortgage contract."""
    log = logger.bind(mortgage_id=mortgage_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        detail = await update_mortgage(session, mortgage_id, data)
    except (
        MortgageNotFoundError,
        InvalidMortgageDatesError,
        DrawdownExceedsContractError,
    ) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="update_mortgage")
    return MortgageDetailResponse.from_detail(detail)


@router.delete("/{mortgage_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mortgage_by_id(
    mortgage_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete a mortgage and its drawdowns and paid marks."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        await delete_mortgage(session, mortgage_id)
    except MortgageNotFoundError as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="delete_mortgage")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{mortgage_id}/drawdowns",
    status_code=status.HTTP_201_CREATED,
    response_model=MortgageDetailResponse,
)
async def post_drawdown(
    mortgage_id: int,
    data: NewDrawdown,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Append a drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await add_drawdown(session, mortgage_id, data)
    except (
        MortgageNotFoundError,
        DrawdownExceedsContractError,
        InvalidMortgageDatesError,
    ) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="add_drawdown")
    return MortgageDetailResponse.from_detail(detail)


@router.patch(
    "/{mortgage_id}/drawdowns/{drawdown_id}",
    response_model=MortgageDetailResponse,
)
async def patch_drawdown(
    mortgage_id: int,
    drawdown_id: int,
    data: DrawdownUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Update one drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        detail = await update_drawdown(
            session,
            mortgage_id=mortgage_id,
            drawdown_id=drawdown_id,
            data=data,
        )
    except (
        MortgageNotFoundError,
        DrawdownNotFoundError,
        DrawdownExceedsContractError,
        InvalidMortgageDatesError,
    ) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="update_drawdown")
    return MortgageDetailResponse.from_detail(detail)


@router.delete(
    "/{mortgage_id}/drawdowns/{drawdown_id}",
    response_model=MortgageDetailResponse,
)
async def delete_drawdown_by_id(
    mortgage_id: int,
    drawdown_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Remove one drawdown and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await delete_drawdown(
            session,
            mortgage_id=mortgage_id,
            drawdown_id=drawdown_id,
        )
    except (MortgageNotFoundError, DrawdownNotFoundError) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="delete_drawdown")
    return MortgageDetailResponse.from_detail(detail)


@router.post(
    "/{mortgage_id}/rate-periods",
    status_code=status.HTTP_201_CREATED,
    response_model=MortgageDetailResponse,
)
async def post_rate_period(
    mortgage_id: int,
    data: NewRatePeriod,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Append a rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await add_rate_period(session, mortgage_id, data)
    except (MortgageNotFoundError, InvalidRatePeriodsError) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="add_rate_period")
    return MortgageDetailResponse.from_detail(detail)


@router.patch(
    "/{mortgage_id}/rate-periods/{period_id}",
    response_model=MortgageDetailResponse,
)
async def patch_rate_period(
    mortgage_id: int,
    period_id: int,
    data: RatePeriodUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Update one rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        detail = await update_rate_period(
            session,
            mortgage_id=mortgage_id,
            period_id=period_id,
            data=data,
        )
    except (
        MortgageNotFoundError,
        RatePeriodNotFoundError,
        InvalidRatePeriodsError,
    ) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="update_rate_period")
    return MortgageDetailResponse.from_detail(detail)


@router.delete(
    "/{mortgage_id}/rate-periods/{period_id}",
    response_model=MortgageDetailResponse,
)
async def delete_rate_period_by_id(
    mortgage_id: int,
    period_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Remove one rate period and return the updated mortgage detail."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await delete_rate_period(
            session,
            mortgage_id=mortgage_id,
            period_id=period_id,
        )
    except (MortgageNotFoundError, RatePeriodNotFoundError) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="delete_rate_period")
    return MortgageDetailResponse.from_detail(detail)


@router.post(
    "/{mortgage_id}/payments",
    response_model=MortgageDetailResponse,
)
async def post_payment_mark(
    mortgage_id: int,
    data: NewMortgagePayment,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Mark a schedule due date as paid."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await mark_payment_paid(session, mortgage_id, data)
    except (
        MortgageNotFoundError,
        UnknownScheduleDateError,
    ) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="mark_payment_paid")
    return MortgageDetailResponse.from_detail(detail)


@router.delete(
    "/{mortgage_id}/payments/{payment_id}",
    response_model=MortgageDetailResponse,
)
async def delete_payment_mark(
    mortgage_id: int,
    payment_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> MortgageDetailResponse:
    """Clear a paid mark for a schedule due date."""
    log = logger.bind(mortgage_id=mortgage_id)
    try:
        detail = await clear_payment_paid(
            session,
            mortgage_id=mortgage_id,
            payment_id=payment_id,
        )
    except (MortgageNotFoundError, PaymentMarkNotFoundError) as exc:
        _raise_mortgage_service_error(exc, log, event_prefix="clear_payment_paid")
    return MortgageDetailResponse.from_detail(detail)
