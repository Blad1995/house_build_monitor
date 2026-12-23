from __future__ import annotations

from httpx import AsyncClient

from database.schema import SCHEMA_NOT_READY_DETAIL


async def test_health_returns_ok_when_schema_ready(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_health_returns_503_when_invoices_table_missing(
    empty_schema_client: AsyncClient,
) -> None:
    response = await empty_schema_client.get("/health")
    assert response.status_code == 503
    assert response.json()["detail"] == SCHEMA_NOT_READY_DETAIL


async def test_list_invoices_returns_503_when_schema_missing(
    empty_schema_client: AsyncClient,
) -> None:
    response = await empty_schema_client.get("/invoices")
    assert response.status_code == 503
    assert response.json()["detail"] == SCHEMA_NOT_READY_DETAIL
