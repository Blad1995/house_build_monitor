from __future__ import annotations

from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse
from loguru import logger
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import router as auth_router
from api.budgets import router as budgets_router
from api.deps import get_db_connection
from api.equipment import router as equipment_router
from api.floor_coverings import router as floor_coverings_router
from api.invoices import router as invoices_router
from api.lines import router as lines_router
from api.mortgages import router as mortgages_router
from api.photos import router as photos_router
from api.plans import router as plans_router
from api.schedule import router as schedule_router
from api.suppliers import router as suppliers_router
from database.schema import (
    SCHEMA_NOT_READY_DETAIL,
    is_missing_table_error,
    upgrade_schema,
)
from logging_setup import configure_logging
from settings import get_settings

configure_logging(get_settings())

app = FastAPI(title="House build monitor", docs_url="/ui", redoc_url=None)
app.include_router(auth_router)
app.include_router(budgets_router)
app.include_router(equipment_router)
app.include_router(floor_coverings_router)
app.include_router(invoices_router)
app.include_router(lines_router)
app.include_router(mortgages_router)
app.include_router(photos_router)
app.include_router(plans_router)
app.include_router(schedule_router)
app.include_router(suppliers_router)


def _schema_not_ready_response() -> JSONResponse:
    logger.warning("database_schema_not_ready")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": SCHEMA_NOT_READY_DETAIL},
    )


@app.exception_handler(OperationalError)
async def operational_error_handler(
    request: Request,
    exc: OperationalError,
) -> JSONResponse:
    """Map missing-table database errors to a stable schema-not-ready response."""
    _ = request
    if is_missing_table_error(exc):
        return _schema_not_ready_response()
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Database error"},
    )


@app.exception_handler(ProgrammingError)
async def programming_error_handler(
    request: Request,
    exc: ProgrammingError,
) -> JSONResponse:
    """Map missing-relation database errors to a stable schema-not-ready response."""
    _ = request
    if is_missing_table_error(exc):
        return _schema_not_ready_response()
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Database error"},
    )


@app.get("/health")
async def health(
    session: Annotated[AsyncSession, Depends(get_db_connection)],
) -> dict[str, str]:
    """Report that the process can answer HTTP and the invoice schema is present."""
    try:
        await session.execute(text("SELECT 1 FROM invoices LIMIT 1"))
    except (OperationalError, ProgrammingError) as exc:
        if is_missing_table_error(exc):
            logger.warning("database_schema_not_ready")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=SCHEMA_NOT_READY_DETAIL,
            ) from None
        raise
    return {"status": "ok"}


def run() -> None:
    """Serve the HTTP API using host and port from settings."""
    import uvicorn

    upgrade_schema()
    cfg = get_settings()
    uvicorn.run(
        "api.app:app",
        host=cfg.api_host,
        port=cfg.api_port,
        log_config=None,
    )
