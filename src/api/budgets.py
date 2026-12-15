from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction, require_user
from api.schemas import BudgetItemListResponse, BudgetItemResponse
from models import BudgetItemUpdate, NewBudgetItem, NewBudgetItemLink
from services.budgets import (
    BudgetItemNotFoundError,
    BudgetLinkHeaderAlreadyLinkedError,
    BudgetLinkInvoiceHasLinesError,
    BudgetLinkInvoiceMismatchError,
    BudgetLinkLineAlreadyLinkedError,
    BudgetLinkNotFoundError,
    create_budget_item,
    delete_budget_item,
    link_budget_item,
    list_budget_items,
    unlink_budget_item,
    update_budget_item,
)
from services.invoices import InvoiceLineNotFoundError, InvoiceNotFoundError

router = APIRouter(
    prefix="/budget",
    tags=["budget"],
    dependencies=[Depends(require_user)],
)


def _raise_budget_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, BudgetItemNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    raise exc


def _raise_link_budget_item_error(exc: Exception, log: Any) -> None:
    if isinstance(exc, BudgetItemNotFoundError):
        log.warning("link_budget_item.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceNotFoundError):
        log.warning("link_budget_item.invoice_not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, InvoiceLineNotFoundError):
        log.warning("link_budget_item.line_not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, BudgetLinkInvoiceMismatchError):
        log.warning("link_budget_item.invoice_mismatch")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, BudgetLinkInvoiceHasLinesError):
        log.warning("link_budget_item.invoice_has_lines")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, BudgetLinkLineAlreadyLinkedError):
        log.warning("link_budget_item.line_already_linked")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, BudgetLinkHeaderAlreadyLinkedError):
        log.warning("link_budget_item.header_already_linked")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    raise exc


@router.get("/items", response_model=BudgetItemListResponse)
async def get_budget_items(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> BudgetItemListResponse:
    """List budget items with planned and real totals."""
    result = await list_budget_items(session)
    return BudgetItemListResponse.from_list_view(result)


@router.post("/items", status_code=status.HTTP_201_CREATED, response_model=BudgetItemResponse)
async def post_budget_item(
    data: NewBudgetItem,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> BudgetItemResponse:
    """Create a budget item with a planned gross price."""
    saved = await create_budget_item(session, data)
    return BudgetItemResponse.from_view(saved)


@router.patch("/items/{item_id}", response_model=BudgetItemResponse)
async def patch_budget_item(
    item_id: int,
    data: BudgetItemUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> BudgetItemResponse:
    """Update fields on an existing budget item."""
    log = logger.bind(budget_item_id=item_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_budget_item(session, item_id, data)
    except BudgetItemNotFoundError as exc:
        _raise_budget_service_error(exc, log, event_prefix="update_budget_item")
    return BudgetItemResponse.from_view(saved)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_budget_item_by_id(
    item_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete a budget item and its invoice links."""
    log = logger.bind(budget_item_id=item_id)
    try:
        await delete_budget_item(session, item_id)
    except BudgetItemNotFoundError as exc:
        _raise_budget_service_error(exc, log, event_prefix="delete_budget_item")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/items/{item_id}/links", response_model=BudgetItemResponse)
async def post_budget_item_link(
    item_id: int,
    data: NewBudgetItemLink,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> BudgetItemResponse:
    """Link an invoice line or a line-less invoice to a budget item."""
    log = logger.bind(
        budget_item_id=item_id,
        invoice_id=data.invoice_id,
        line_id=data.invoice_line_id,
    )
    try:
        saved = await link_budget_item(session, item_id, data)
    except (
        BudgetItemNotFoundError,
        InvoiceNotFoundError,
        InvoiceLineNotFoundError,
        BudgetLinkInvoiceMismatchError,
        BudgetLinkInvoiceHasLinesError,
        BudgetLinkLineAlreadyLinkedError,
        BudgetLinkHeaderAlreadyLinkedError,
    ) as exc:
        _raise_link_budget_item_error(exc, log)
    return BudgetItemResponse.from_view(saved)


@router.delete("/items/{item_id}/links/{link_id}", response_model=BudgetItemResponse)
async def delete_budget_item_link(
    item_id: int,
    link_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> BudgetItemResponse:
    """Remove one link from a budget item."""
    log = logger.bind(budget_item_id=item_id, link_id=link_id)
    try:
        saved = await unlink_budget_item(session, item_id, link_id)
    except BudgetItemNotFoundError as exc:
        _raise_budget_service_error(exc, log, event_prefix="unlink_budget_item")
    except BudgetLinkNotFoundError as exc:
        log.warning("unlink_budget_item.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return BudgetItemResponse.from_view(saved)
