from __future__ import annotations

from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, require_user
from api.schemas import InvoiceResponse
from models import InvoiceListFilters, InvoiceUpdate, NewInvoice
from services.invoices import (
    InvoiceBudgetHeaderLinkedError,
    InvoiceNetDerivedError,
    InvoiceNotFoundError,
    create_invoice,
    delete_invoice,
    get_invoice,
    list_invoices,
    update_invoice,
)
from services.suppliers import SupplierNotFoundError

router = APIRouter(
    prefix="/invoices",
    tags=["invoices"],
    dependencies=[Depends(require_user)],
)


def _raise_invoice_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, InvoiceNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceNetDerivedError):
        log.warning(f"{event_prefix}.net_derived_from_lines")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, InvoiceBudgetHeaderLinkedError):
        log.warning(f"{event_prefix}.budget_header_linked")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, SupplierNotFoundError):
        log.warning(f"{event_prefix}.supplier_not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    raise exc


@router.post("", status_code=status.HTTP_201_CREATED, response_model=InvoiceResponse)
async def post_invoice(
    data: NewInvoice,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Create an expense invoice with optional line items."""
    log = logger.bind()
    try:
        saved = await create_invoice(session, data)
    except (InvoiceNotFoundError, InvoiceNetDerivedError, SupplierNotFoundError) as exc:
        _raise_invoice_service_error(exc, log, event_prefix="create_invoice")
    return InvoiceResponse.from_invoice(saved)


@router.get("", response_model=list[InvoiceResponse])
async def get_invoices(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
    name: str | None = None,
    category: Annotated[list[str] | None, Query()] = None,
    mortgage_can_cover: bool | None = None,
    paid_status: Annotated[list[Literal["unpaid", "partial", "paid"]] | None, Query()] = None,
    payment_date_from: date | None = None,
    payment_date_to: date | None = None,
    supplier_id: int | None = None,
) -> list[InvoiceResponse]:
    """List expense invoices, optionally filtered by query parameters."""
    log = logger.bind()
    filters = InvoiceListFilters(
        name=name,
        categories=category or [],
        mortgage_can_cover=mortgage_can_cover,
        paid_statuses=paid_status or [],
        payment_date_from=payment_date_from,
        payment_date_to=payment_date_to,
        supplier_id=supplier_id,
    )
    rows = await list_invoices(session, filters)
    log.bind(result_count=len(rows)).debug("list_invoices.completed")
    return [InvoiceResponse.from_invoice(row) for row in rows]


@router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice_by_id(
    invoice_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> InvoiceResponse:
    """Return one expense invoice by id."""
    log = logger.bind(invoice_id=invoice_id)
    try:
        invoice = await get_invoice(session, invoice_id)
    except InvoiceNotFoundError as exc:
        _raise_invoice_service_error(exc, log, event_prefix="get_invoice")
    return InvoiceResponse.from_invoice(invoice)


@router.patch("/{invoice_id}", response_model=InvoiceResponse)
async def patch_invoice(
    invoice_id: int,
    data: InvoiceUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> InvoiceResponse:
    """Update header fields on an existing expense invoice."""
    log = logger.bind(invoice_id=invoice_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_invoice(session, invoice_id, data)
    except (InvoiceNotFoundError, InvoiceNetDerivedError, SupplierNotFoundError) as exc:
        _raise_invoice_service_error(exc, log, event_prefix="update_invoice")
    return InvoiceResponse.from_invoice(saved)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_invoice_by_id(
    invoice_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete an expense invoice and its line items."""
    log = logger.bind(invoice_id=invoice_id)
    try:
        await delete_invoice(session, invoice_id)
    except InvoiceNotFoundError as exc:
        _raise_invoice_service_error(exc, log, event_prefix="delete_invoice")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
