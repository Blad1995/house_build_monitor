from __future__ import annotations

from fastapi import FastAPI

from api.invoices import router as invoices_router
from api.lines import router as lines_router

app = FastAPI(title="House build monitor")
app.include_router(invoices_router)
app.include_router(lines_router)


@app.get("/health")
async def health() -> dict[str, str]:
    """Report that the process can answer HTTP."""
    return {"status": "ok"}


def run() -> None:
    """Serve the HTTP API on localhost port 8000."""
    import uvicorn

    uvicorn.run("api.app:app", host="127.0.0.1", port=8000)
