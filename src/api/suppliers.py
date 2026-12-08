from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_db_connection, get_db_transaction
from api.schemas import SupplierResponse
from models import NewSupplier, SupplierUpdate
from services.suppliers import (
    SupplierInUseError,
    SupplierNotFoundError,
    create_supplier,
    delete_supplier,
    get_supplier,
    list_suppliers,
    update_supplier,
)

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


def _raise_supplier_service_error(exc: Exception, log: Any, *, event_prefix: str) -> None:
    if isinstance(exc, SupplierNotFoundError):
        log.warning(f"{event_prefix}.not_found")
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, SupplierInUseError):
        log.warning(f"{event_prefix}.in_use")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    raise exc


@router.post("", status_code=status.HTTP_201_CREATED, response_model=SupplierResponse)
async def post_supplier(
    data: NewSupplier,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SupplierResponse:
    """Create a supplier who can receive invoice payments."""
    saved = await create_supplier(session, data)
    return SupplierResponse.model_validate(saved, from_attributes=True)


@router.get("", response_model=list[SupplierResponse])
async def get_suppliers(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> list[SupplierResponse]:
    """List all suppliers."""
    rows = await list_suppliers(session)
    return [SupplierResponse.model_validate(row, from_attributes=True) for row in rows]


@router.get("/{supplier_id}", response_model=SupplierResponse)
async def get_supplier_by_id(
    supplier_id: int,
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> SupplierResponse:
    """Return one supplier by id."""
    log = logger.bind(supplier_id=supplier_id)
    try:
        supplier = await get_supplier(session, supplier_id)
    except SupplierNotFoundError as exc:
        _raise_supplier_service_error(exc, log, event_prefix="get_supplier")
    return SupplierResponse.model_validate(supplier, from_attributes=True)


@router.patch("/{supplier_id}", response_model=SupplierResponse)
async def patch_supplier(
    supplier_id: int,
    data: SupplierUpdate,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> SupplierResponse:
    """Update fields on an existing supplier."""
    log = logger.bind(supplier_id=supplier_id)
    if not data.model_fields_set:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="pass at least one field to update",
        )
    try:
        saved = await update_supplier(session, supplier_id, data)
    except SupplierNotFoundError as exc:
        _raise_supplier_service_error(exc, log, event_prefix="update_supplier")
    return SupplierResponse.model_validate(saved, from_attributes=True)


@router.delete("/{supplier_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_supplier_by_id(
    supplier_id: int,
    session: Annotated[AsyncSession, Depends(get_db_transaction)],
) -> Response:
    """Delete a supplier that is not linked to any invoice."""
    log = logger.bind(supplier_id=supplier_id)
    try:
        await delete_supplier(session, supplier_id)
    except (SupplierNotFoundError, SupplierInUseError) as exc:
        _raise_supplier_service_error(exc, log, event_prefix="delete_supplier")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
