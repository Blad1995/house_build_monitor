from __future__ import annotations

from factories import InvoiceFactory, SupplierFactory
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


async def test_post_supplier(client: AsyncClient) -> None:
    response = await client.post(
        "/suppliers",
        json={
            "name": "Jan Novák",
            "email": "jan@example.cz",
            "bank_account_number": "19-2000145399/0800",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Jan Novák"
    assert body["email"] == "jan@example.cz"
    assert body["telephone"] is None
    assert body["website"] is None


async def test_post_supplier_with_website(client: AsyncClient) -> None:
    response = await client.post(
        "/suppliers",
        json={
            "name": "Web Co",
            "email": "hello@acme.example",
            "bank_account_number": "19-2000145399/0800",
            "website": "https://acme.example/cz",
        },
    )
    assert response.status_code == 201
    assert response.json()["website"] == "https://acme.example/cz"


async def test_post_supplier_invalid_website_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/suppliers",
        json={
            "name": "Bad URL",
            "email": "bad@example.cz",
            "bank_account_number": "19-2000145399/0800",
            "website": "not-a-url",
        },
    )
    assert response.status_code == 422


async def test_patch_supplier_website_and_clear(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    supplier = await SupplierFactory.create_async()
    await seed_session.commit()

    set_website = await client.patch(
        f"/suppliers/{supplier.id}",
        json={"website": "https://acme.example/"},
    )
    assert set_website.status_code == 200
    assert set_website.json()["website"] == "https://acme.example/"

    clear_website = await client.patch(
        f"/suppliers/{supplier.id}",
        json={"website": None},
    )
    assert clear_website.status_code == 200
    assert clear_website.json()["website"] is None


async def test_list_and_get_suppliers(client: AsyncClient, seed_session: AsyncSession) -> None:
    created = await SupplierFactory.create_async(name="Alpha")
    await SupplierFactory.create_async(name="Beta")
    await seed_session.commit()

    listed = await client.get("/suppliers")
    assert listed.status_code == 200
    assert len(listed.json()) == 2

    one = await client.get(f"/suppliers/{created.id}")
    assert one.status_code == 200
    assert one.json()["name"] == "Alpha"


async def test_get_missing_supplier_returns_404(client: AsyncClient) -> None:
    response = await client.get("/suppliers/99999")
    assert response.status_code == 404


async def test_patch_supplier(client: AsyncClient, seed_session: AsyncSession) -> None:
    supplier = await SupplierFactory.create_async()
    await seed_session.commit()

    response = await client.patch(
        f"/suppliers/{supplier.id}",
        json={"telephone": "+420123456789"},
    )
    assert response.status_code == 200
    assert response.json()["telephone"] == "+420123456789"


async def test_patch_supplier_empty_body_returns_422(client: AsyncClient) -> None:
    response = await client.patch("/suppliers/1", json={})
    assert response.status_code == 422


async def test_delete_supplier_ok(client: AsyncClient, seed_session: AsyncSession) -> None:
    supplier = await SupplierFactory.create_async()
    await seed_session.commit()

    deleted = await client.delete(f"/suppliers/{supplier.id}")
    assert deleted.status_code == 204

    missing = await client.get(f"/suppliers/{supplier.id}")
    assert missing.status_code == 404


async def test_delete_supplier_linked_to_invoice_returns_409(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    supplier = await SupplierFactory.create_async()
    await InvoiceFactory.create_async(supplier_id=supplier.id)
    await seed_session.commit()

    response = await client.delete(f"/suppliers/{supplier.id}")
    assert response.status_code == 409
