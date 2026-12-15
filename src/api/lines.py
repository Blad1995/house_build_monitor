from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_transaction, require_user
from api.invoices import _raise_invoice_service_error
from api.schemas import InvoiceResponse
from models import InvoiceLineUpdate, NewInvoiceLine
from services.invoices import (
    InvoiceBudgetHeaderLinkedError,
    InvoiceLineNotFoundError,
    InvoiceNetDerivedError,
    InvoiceNotFoundError,
    add_line,
    delete_line,
    update_line,
)

router = APIRouter(tags=["lines"], dependencies=[Depends(require_user)])


def _raise_line_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, InvoiceNotFoundError):
        log.warning(f"{event_prefix}.invoice_not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceLineNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceNetDerivedError):
        log.warning(f"{event_prefix}.net_derived_from_lines")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    raise exc


@router.post(
    "/invoices/{invoice_id}/lines",
    status_code=status.HTTP_201_CREATED,
    response_model=InvoiceResponse,
)
async def post_line(
    invoice_id: int,
    data: NewInvoiceLine,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Add a line item and refresh the parent invoice net price."""
    log = logger.bind(invoice_id=invoice_id)
    try:
        saved = await add_line(session, invoice_id, data)
    except (
        InvoiceNotFoundError,
        InvoiceNetDerivedError,
        InvoiceBudgetHeaderLinkedError,
    ) as exc:
        _raise_invoice_service_error(exc, log, event_prefix="add_line")
    return InvoiceResponse.from_invoice(saved)


@router.patch("/lines/{line_id}", response_model=InvoiceResponse)
async def patch_line(
    line_id: int,
    data: InvoiceLineUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Change a line item and refresh the parent invoice net."""
    log = logger.bind(line_id=line_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass label and/or price_without_vat",
        )
    try:
        saved = await update_line(session, line_id, data)
    except (InvoiceLineNotFoundError, InvoiceNetDerivedError) as exc:
        _raise_line_service_error(exc, log, event_prefix="update_line")
    return InvoiceResponse.from_invoice(saved)


@router.delete("/lines/{line_id}", response_model=InvoiceResponse)
async def delete_line_by_id(
    line_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Remove a line item and leave net unchanged when no lines remain."""
    log = logger.bind(line_id=line_id)
    try:
        saved = await delete_line(session, line_id)
    except InvoiceLineNotFoundError as exc:
        _raise_line_service_error(exc, log, event_prefix="delete_line")
    return InvoiceResponse.from_invoice(saved)
