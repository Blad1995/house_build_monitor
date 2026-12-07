from __future__ import annotations

import pytest
from db_guard import assert_safe_test_database
from factories import InvoiceFactory, InvoiceLineFactory
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import DEFAULT_SQLITE_URL
from database.connection import async_engine as app_async_engine


def test_guard_refuses_production_database() -> None:
    with pytest.raises(RuntimeError, match="refusing to use the production database in tests"):
        assert_safe_test_database(DEFAULT_SQLITE_URL, app_async_engine)
    with pytest.raises(RuntimeError, match="refusing to use the production database in tests"):
        assert_safe_test_database("sqlite+aiosqlite://", app_async_engine)


async def test_health(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_post_invoice_without_lines(client: AsyncClient) -> None:
    response = await client.post(
        "/invoices",
        json={
            "name": "Flat roof",
            "category": "materials",
            "vat_rate_percent": "21",
            "price_without_vat": "100",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["price_without_vat"] == "100.00"
    assert body["price_with_vat"] == "121.00"


async def test_post_invoice_line_net_mismatch_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/invoices",
        json={
            "name": "Flat roof",
            "category": "materials",
            "vat_rate_percent": "21",
            "price_without_vat": "100",
            "lines": [{"label": "Tiles", "price_without_vat": "10"}],
        },
    )
    assert response.status_code == 422


async def test_post_invoice_with_lines_derives_net(client: AsyncClient) -> None:
    response = await client.post(
        "/invoices",
        json={
            "name": "Mixed",
            "category": "materials",
            "vat_rate_percent": "21",
            "lines": [
                {"label": "A", "price_without_vat": "10"},
                {"label": "B", "price_without_vat": "5"},
            ],
        },
    )
    assert response.status_code == 201
    assert response.json()["price_without_vat"] == "15.00"


async def test_list_and_get_invoices(client: AsyncClient, seed_session: AsyncSession) -> None:
    await InvoiceFactory.create_async(name="First")
    await InvoiceFactory.create_async(name="Second")
    await seed_session.commit()

    listed = await client.get("/invoices")
    assert listed.status_code == 200
    assert len(listed.json()) == 2

    invoice_id = listed.json()[0]["id"]
    one = await client.get(f"/invoices/{invoice_id}")
    assert one.status_code == 200
    assert one.json()["id"] == invoice_id


async def test_get_missing_invoice_returns_404(client: AsyncClient) -> None:
    response = await client.get("/invoices/99999")
    assert response.status_code == 404


async def test_patch_net_with_lines_returns_409(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="40.00")
    await InvoiceLineFactory.create_async(invoice_id=invoice.id, price_without_vat="40.00")
    await seed_session.commit()

    response = await client.patch(
        f"/invoices/{invoice.id}",
        json={"price_without_vat": "99"},
    )
    assert response.status_code == 409


async def test_patch_invoice_empty_body_returns_422(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async()
    await seed_session.commit()

    response = await client.patch(f"/invoices/{invoice.id}", json={})
    assert response.status_code == 422


async def test_post_line_on_invoice_without_lines(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="100.00")
    await seed_session.commit()

    response = await client.post(
        f"/invoices/{invoice.id}/lines",
        json={"label": "Extra", "price_without_vat": "25"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"] == invoice.id
    assert body["price_without_vat"] == "25.00"


async def test_patch_line_updates_parent(client: AsyncClient, seed_session: AsyncSession) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="40.00")
    line = await InvoiceLineFactory.create_async(invoice_id=invoice.id, label="Old label")
    await seed_session.commit()

    response = await client.patch(f"/lines/{line.id}", json={"label": "New label"})
    assert response.status_code == 200
    assert response.json()["lines"][0]["label"] == "New label"


async def test_patch_line_empty_body_returns_422(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async()
    line = await InvoiceLineFactory.create_async(invoice_id=invoice.id)
    await seed_session.commit()

    response = await client.patch(f"/lines/{line.id}", json={})
    assert response.status_code == 422


async def test_delete_last_line_keeps_net(client: AsyncClient, seed_session: AsyncSession) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="40.00")
    line = await InvoiceLineFactory.create_async(invoice_id=invoice.id, price_without_vat="40.00")
    await seed_session.commit()

    response = await client.delete(f"/lines/{line.id}")
    assert response.status_code == 200
    assert response.json()["price_without_vat"] == "40.00"
    assert response.json()["lines"] == []


async def test_delete_missing_line_returns_404(client: AsyncClient) -> None:
    response = await client.delete("/lines/99999")
    assert response.status_code == 404


async def test_delete_invoice_returns_204(client: AsyncClient, seed_session: AsyncSession) -> None:
    invoice = await InvoiceFactory.create_async()
    await seed_session.commit()

    deleted = await client.delete(f"/invoices/{invoice.id}")
    assert deleted.status_code == 204

    missing = await client.get(f"/invoices/{invoice.id}")
    assert missing.status_code == 404
