from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_transaction
from api.invoices import _raise_invoice_service_error
from api.schemas import InvoiceResponse
from models import InvoiceLineUpdate, NewInvoiceLine
from services.invoices import (
    InvoiceLineNotFoundError,
    InvoiceNetDerivedError,
    InvoiceNotFoundError,
    add_line,
    delete_line,
    update_line,
)

router = APIRouter(tags=["lines"])


def _raise_line_service_error(exc: Exception) -> None:
    if isinstance(exc, (InvoiceNotFoundError, InvoiceLineNotFoundError)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceNetDerivedError):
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
    try:
        saved = await add_line(session, invoice_id, data)
    except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
        _raise_invoice_service_error(exc)
    return InvoiceResponse.from_invoice(saved)


@router.patch("/lines/{line_id}", response_model=InvoiceResponse)
async def patch_line(
    line_id: int,
    data: InvoiceLineUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Change a line item and refresh the parent invoice net."""
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass label and/or price_without_vat",
        )
    try:
        saved = await update_line(session, line_id, data)
    except (InvoiceLineNotFoundError, InvoiceNetDerivedError) as exc:
        _raise_line_service_error(exc)
    return InvoiceResponse.from_invoice(saved)


@router.delete("/lines/{line_id}", response_model=InvoiceResponse)
async def delete_line_by_id(
    line_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Remove a line item and leave net unchanged when no lines remain."""
    try:
        saved = await delete_line(session, line_id)
    except InvoiceLineNotFoundError as exc:
        _raise_line_service_error(exc)
    return InvoiceResponse.from_invoice(saved)
