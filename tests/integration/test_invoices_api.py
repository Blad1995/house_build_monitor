from __future__ import annotations

from datetime import date
from decimal import Decimal

from factories import InvoiceFactory, InvoiceLineFactory, SupplierFactory
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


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
    assert body["supplier"] is None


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


async def test_list_invoices_name_filter_case_insensitive_substring(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Roof tiles")
    await InvoiceFactory.create_async(name="Windows")
    await seed_session.commit()

    response = await client.get("/invoices", params={"name": "roof"})
    assert response.status_code == 200
    names = [row["name"] for row in response.json()]
    assert names == ["Roof tiles"]


async def test_list_invoices_single_category_filter(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Tiles", category="materials")
    await InvoiceFactory.create_async(name="Crew", category="labour")
    await seed_session.commit()

    response = await client.get("/invoices", params={"category": "materials"})
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["category"] == "materials"


async def test_list_invoices_multiple_category_filters(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Tiles", category="materials")
    await InvoiceFactory.create_async(name="Crew", category="labour")
    await InvoiceFactory.create_async(name="Permit", category="fees")
    await seed_session.commit()

    response = await client.get(
        "/invoices",
        params=[("category", "materials"), ("category", "labour")],
    )
    assert response.status_code == 200
    categories = {row["category"] for row in response.json()}
    assert categories == {"materials", "labour"}


async def test_list_invoices_mortgage_can_cover_filter(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Eligible", mortgage_can_cover=True)
    await InvoiceFactory.create_async(name="Not eligible", mortgage_can_cover=False)
    await seed_session.commit()

    response = await client.get("/invoices", params={"mortgage_can_cover": "true"})
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["name"] == "Eligible"


async def test_list_invoices_payment_date_range_excludes_out_of_range_and_null(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="In range", payment_date=date(2026, 1, 15))
    await InvoiceFactory.create_async(name="After range", payment_date=date(2026, 2, 1))
    await InvoiceFactory.create_async(name="No date", payment_date=None)
    await seed_session.commit()

    response = await client.get(
        "/invoices",
        params={
            "payment_date_from": "2026-01-01",
            "payment_date_to": "2026-01-31",
        },
    )
    assert response.status_code == 200
    names = [row["name"] for row in response.json()]
    assert names == ["In range"]


async def test_list_invoices_without_date_params_includes_null_payment_date(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Dated", payment_date=date(2026, 1, 15))
    await InvoiceFactory.create_async(name="No date", payment_date=None)
    await seed_session.commit()

    response = await client.get("/invoices")
    assert response.status_code == 200
    names = {row["name"] for row in response.json()}
    assert names == {"Dated", "No date"}


async def test_list_invoices_paid_status_unpaid(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Unpaid", paid_amount=Decimal("0.00"))
    await InvoiceFactory.create_async(name="Partial", paid_amount=Decimal("10.00"))
    await seed_session.commit()

    response = await client.get("/invoices", params={"paid_status": "unpaid"})
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["paid_amount"] == "0.00"
    assert rows[0]["paid_status"] == "unpaid"


async def test_list_invoices_paid_status_partial(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Partial", paid_amount=Decimal("10.00"))
    await InvoiceFactory.create_async(name="Unpaid", paid_amount=Decimal("0.00"))
    await seed_session.commit()

    response = await client.get("/invoices", params={"paid_status": "partial"})
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["paid_amount"] == "10.00"
    assert rows[0]["paid_status"] == "partial"


async def test_list_invoices_paid_status_paid(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Fully paid", paid_amount=Decimal("121.00"))
    await InvoiceFactory.create_async(name="Overpaid", paid_amount=Decimal("200.00"))
    await InvoiceFactory.create_async(name="Unpaid", paid_amount=Decimal("0.00"))
    await seed_session.commit()

    response = await client.get("/invoices", params={"paid_status": "paid"})
    assert response.status_code == 200
    paid_amounts = {row["paid_amount"] for row in response.json()}
    assert paid_amounts == {"121.00", "200.00"}
    assert all(row["paid_status"] == "paid" for row in response.json())


async def test_list_invoices_zero_gross_invoice_has_paid_status_paid(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(
        name="Zero gross",
        price_without_vat=Decimal("0.00"),
        vat_rate_percent=Decimal("0.00"),
        paid_amount=Decimal("0.00"),
    )
    await seed_session.commit()

    response = await client.get("/invoices", params={"paid_status": "paid"})
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["name"] == "Zero gross"
    assert rows[0]["paid_status"] == "paid"


async def test_list_invoices_name_and_category_filters_combine(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Roof tiles", category="materials")
    await InvoiceFactory.create_async(name="Roof labour", category="labour")
    await InvoiceFactory.create_async(name="Windows", category="materials")
    await seed_session.commit()

    response = await client.get(
        "/invoices",
        params={"name": "roof", "category": "materials"},
    )
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["name"] == "Roof tiles"


async def test_list_invoices_multiple_paid_statuses(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    await InvoiceFactory.create_async(name="Unpaid", paid_amount=Decimal("0.00"))
    await InvoiceFactory.create_async(name="Partial", paid_amount=Decimal("10.00"))
    await InvoiceFactory.create_async(name="Fully paid", paid_amount=Decimal("121.00"))
    await seed_session.commit()

    response = await client.get(
        "/invoices",
        params=[("paid_status", "unpaid"), ("paid_status", "paid")],
    )
    assert response.status_code == 200
    names = {row["name"] for row in response.json()}
    assert names == {"Unpaid", "Fully paid"}


async def test_list_invoices_supplier_filter(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    match = await SupplierFactory.create_async(name="Match Co")
    other = await SupplierFactory.create_async(name="Other Co")
    await InvoiceFactory.create_async(name="From match", supplier_id=match.id)
    await InvoiceFactory.create_async(name="From other", supplier_id=other.id)
    await InvoiceFactory.create_async(name="No supplier")
    await seed_session.commit()

    response = await client.get("/invoices", params={"supplier_id": match.id})
    assert response.status_code == 200
    names = [row["name"] for row in response.json()]
    assert names == ["From match"]


async def test_list_invoices_invalid_paid_status_returns_422(client: AsyncClient) -> None:
    response = await client.get("/invoices", params={"paid_status": "foo"})
    assert response.status_code == 422


async def test_post_invoice_with_supplier_nests_supplier(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    supplier = await SupplierFactory.create_async(
        name="Payee Co",
        email="pay@payee.example",
        bank_account_number="111/2222",
    )
    await seed_session.commit()

    response = await client.post(
        "/invoices",
        json={
            "name": "Invoice with payee",
            "category": "materials",
            "vat_rate_percent": "21",
            "price_without_vat": "100",
            "supplier_id": supplier.id,
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["supplier"]["id"] == supplier.id
    assert body["supplier"]["name"] == "Payee Co"


async def test_post_invoice_invalid_supplier_id_returns_404(client: AsyncClient) -> None:
    response = await client.post(
        "/invoices",
        json={
            "name": "Bad link",
            "category": "materials",
            "vat_rate_percent": "21",
            "price_without_vat": "100",
            "supplier_id": 99999,
        },
    )
    assert response.status_code == 404


async def test_patch_invoice_clears_supplier(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    supplier = await SupplierFactory.create_async()
    invoice = await InvoiceFactory.create_async(supplier_id=supplier.id)
    await seed_session.commit()

    response = await client.patch(
        f"/invoices/{invoice.id}",
        json={"supplier_id": None},
    )
    assert response.status_code == 200
    assert response.json()["supplier"] is None


async def test_get_invoice_with_linked_supplier(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    supplier = await SupplierFactory.create_async(name="Linked")
    invoice = await InvoiceFactory.create_async(supplier_id=supplier.id)
    await seed_session.commit()

    response = await client.get(f"/invoices/{invoice.id}")
    assert response.status_code == 200
    assert response.json()["supplier"]["name"] == "Linked"
