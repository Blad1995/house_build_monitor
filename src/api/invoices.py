from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction
from api.schemas import InvoiceResponse
from models import InvoiceUpdate, NewInvoice
from services.invoices import (
    InvoiceNetDerivedError,
    InvoiceNotFoundError,
    create_invoice,
    delete_invoice,
    get_invoice,
    list_invoices,
    update_invoice,
)

router = APIRouter(prefix="/invoices", tags=["invoices"])


def _raise_invoice_service_error(exc: Exception) -> None:
    if isinstance(exc, InvoiceNotFoundError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceNetDerivedError):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    raise exc


@router.post("", status_code=status.HTTP_201_CREATED, response_model=InvoiceResponse)
async def post_invoice(
    data: NewInvoice,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Create an expense invoice with optional line items."""
    try:
        saved = await create_invoice(session, data)
    except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
        _raise_invoice_service_error(exc)
    return InvoiceResponse.from_invoice(saved)


@router.get("", response_model=list[InvoiceResponse])
async def get_invoices(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> list[InvoiceResponse]:
    """List all expense invoices."""
    rows = await list_invoices(session)
    return [InvoiceResponse.from_invoice(row) for row in rows]


@router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice_by_id(
    invoice_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> InvoiceResponse:
    """Return one expense invoice by id."""
    try:
        invoice = await get_invoice(session, invoice_id)
    except InvoiceNotFoundError as exc:
        _raise_invoice_service_error(exc)
    return InvoiceResponse.from_invoice(invoice)


@router.patch("/{invoice_id}", response_model=InvoiceResponse)
async def patch_invoice(
    invoice_id: int,
    data: InvoiceUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Update header fields on an existing expense invoice."""
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_invoice(session, invoice_id, data)
    except (InvoiceNotFoundError, InvoiceNetDerivedError) as exc:
        _raise_invoice_service_error(exc)
    return InvoiceResponse.from_invoice(saved)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_invoice_by_id(
    invoice_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete an expense invoice and its line items."""
    try:
        await delete_invoice(session, invoice_id)
    except InvoiceNotFoundError as exc:
        _raise_invoice_service_error(exc)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
