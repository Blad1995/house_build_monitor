from __future__ import annotations

import sys
from pathlib import Path

_src_root = Path(__file__).resolve().parent.parent
if _src_root.name == "src" and str(_src_root) not in sys.path:
    sys.path.insert(0, str(_src_root))

from fastapi import FastAPI

from api.auth import router as auth_router
from api.budgets import router as budgets_router
from api.equipment import router as equipment_router
from api.invoices import router as invoices_router
from api.lines import router as lines_router
from api.mortgages import router as mortgages_router
from api.photos import router as photos_router
from api.plans import router as plans_router
from api.schedule import router as schedule_router
from api.suppliers import router as suppliers_router
from logging_setup import configure_logging
from settings import get_settings

configure_logging(get_settings())

app = FastAPI(title="House build monitor", docs_url="/ui", redoc_url=None)
app.include_router(auth_router)
app.include_router(budgets_router)
app.include_router(equipment_router)
app.include_router(invoices_router)
app.include_router(lines_router)
app.include_router(mortgages_router)
app.include_router(photos_router)
app.include_router(plans_router)
app.include_router(schedule_router)
app.include_router(suppliers_router)


@app.get("/health")
async def health() -> dict[str, str]:
    """Report that the process can answer HTTP."""
    return {"status": "ok"}


def run() -> None:
    """Serve the HTTP API using host and port from settings."""
    import uvicorn

    cfg = get_settings()
    uvicorn.run(
        "api.app:app",
        host=cfg.api_host,
        port=cfg.api_port,
        log_config=None,
    )
