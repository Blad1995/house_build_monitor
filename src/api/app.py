from __future__ import annotations

from fastapi import FastAPI

from api.invoices import router as invoices_router
from api.lines import router as lines_router

app = FastAPI(title="House build monitor", docs_url="/ui", redoc_url=None)
app.include_router(invoices_router)
app.include_router(lines_router)


@app.get("/health")
async def health() -> dict[str, str]:
    """Report that the process can answer HTTP."""
    return {"status": "ok"}


def run() -> None:
    """Serve the HTTP API using host and port from settings."""
    import uvicorn

    from settings import get_settings

    cfg = get_settings()
    uvicorn.run("api.app:app", host=cfg.api_host, port=cfg.api_port)
