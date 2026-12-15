from __future__ import annotations

from decimal import Decimal

from factories import InvoiceFactory, InvoiceLineFactory
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from services.invoices import price_with_vat


async def _create_budget_item(
    client: AsyncClient,
    *,
    name: str = "Roof budget",
    category: str = "Střecha",
    planned_price: str = "500000.00",
) -> dict:
    response = await client.post(
        "/budget/items",
        json={
            "name": name,
            "category": category,
            "planned_price": planned_price,
        },
    )
    assert response.status_code == 201
    return response.json()


async def _budget_item_from_list(client: AsyncClient, item_id: int) -> dict | None:
    response = await client.get("/budget/items")
    assert response.status_code == 200
    for item in response.json()["items"]:
        if item["id"] == item_id:
            return item
    return None


def _money_str(amount: Decimal) -> str:
    return f"{amount:.2f}"


async def test_create_budget_item_null_real_and_list_totals(client: AsyncClient) -> None:
    planned = "250000.50"
    created = await _create_budget_item(client, planned_price=planned)
    assert created["real_price"] is None
    assert created["links"] == []

    listed = await client.get("/budget/items")
    assert listed.status_code == 200
    body = listed.json()
    assert body["total_real"] == "0.00"
    assert body["total_planned"] == planned


async def test_link_two_lines_different_vat_rates_real_price(client: AsyncClient) -> None:
    invoice_a = await client.post(
        "/invoices",
        json={
            "name": "VAT 21",
            "category": "materials",
            "vat_rate_percent": "21",
            "lines": [{"label": "Line A", "price_without_vat": "100"}],
        },
    )
    assert invoice_a.status_code == 201
    inv_a_body = invoice_a.json()
    line_a_id = inv_a_body["lines"][0]["id"]

    invoice_b = await client.post(
        "/invoices",
        json={
            "name": "VAT 12",
            "category": "materials",
            "vat_rate_percent": "12",
            "lines": [{"label": "Line B", "price_without_vat": "100"}],
        },
    )
    assert invoice_b.status_code == 201
    inv_b_body = invoice_b.json()
    line_b_id = inv_b_body["lines"][0]["id"]

    item = await _create_budget_item(client, name="Mixed VAT links")
    item_id = item["id"]

    first_link = await client.post(
        f"/budget/items/{item_id}/links",
        json={"invoice_id": inv_a_body["id"], "invoice_line_id": line_a_id},
    )
    assert first_link.status_code == 200

    second_link = await client.post(
        f"/budget/items/{item_id}/links",
        json={"invoice_id": inv_b_body["id"], "invoice_line_id": line_b_id},
    )
    assert second_link.status_code == 200
    linked = second_link.json()

    gross_a = price_with_vat(Decimal("100"), Decimal("21"))
    gross_b = price_with_vat(Decimal("100"), Decimal("12"))
    expected_real = gross_a + gross_b
    assert linked["real_price"] == _money_str(expected_real)

    wrong_at_21 = price_with_vat(Decimal("200"), Decimal("21"))
    wrong_at_12 = price_with_vat(Decimal("200"), Decimal("12"))
    assert linked["real_price"] != _money_str(wrong_at_21)
    assert linked["real_price"] != _money_str(wrong_at_12)
    assert len(linked["links"]) == 2


async def test_link_header_invoice_without_lines_real_price(client: AsyncClient) -> None:
    invoice = await client.post(
        "/invoices",
        json={
            "name": "Permit fee",
            "category": "fees",
            "vat_rate_percent": "21",
            "price_without_vat": "100",
        },
    )
    assert invoice.status_code == 201
    inv_body = invoice.json()
    assert inv_body["price_with_vat"] == "121.00"

    item = await _create_budget_item(client, name="Permit budget")
    link = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": inv_body["id"]},
    )
    assert link.status_code == 200
    linked = link.json()
    assert linked["real_price"] == inv_body["price_with_vat"]
    assert linked["links"][0]["invoice_line_id"] is None


async def test_link_header_invoice_with_lines_returns_409(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="50.00")
    await InvoiceLineFactory.create_async(
        invoice_id=invoice.id,
        price_without_vat="50.00",
    )
    await seed_session.commit()

    item = await _create_budget_item(client)
    response = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id},
    )
    assert response.status_code == 409


async def test_link_same_line_twice_returns_409(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="40.00")
    line = await InvoiceLineFactory.create_async(
        invoice_id=invoice.id,
        price_without_vat="40.00",
    )
    await seed_session.commit()

    item = await _create_budget_item(client)
    first = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id, "invoice_line_id": line.id},
    )
    assert first.status_code == 200

    duplicate = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id, "invoice_line_id": line.id},
    )
    assert duplicate.status_code == 409


async def test_link_line_invoice_mismatch_returns_409(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice_one = await InvoiceFactory.create_async(name="First invoice")
    invoice_two = await InvoiceFactory.create_async(
        name="Second invoice", price_without_vat="30.00"
    )
    line_on_two = await InvoiceLineFactory.create_async(
        invoice_id=invoice_two.id,
        price_without_vat="30.00",
    )
    await seed_session.commit()

    item = await _create_budget_item(client)
    response = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice_one.id, "invoice_line_id": line_on_two.id},
    )
    assert response.status_code == 409


async def test_post_line_when_header_linked_returns_409_and_invoice_stays_lineless(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="100.00")
    await seed_session.commit()

    item = await _create_budget_item(client)
    linked = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id},
    )
    assert linked.status_code == 200

    add_line = await client.post(
        f"/invoices/{invoice.id}/lines",
        json={"label": "Blocked", "price_without_vat": "25"},
    )
    assert add_line.status_code == 409

    fetched = await client.get(f"/invoices/{invoice.id}")
    assert fetched.status_code == 200
    assert fetched.json()["lines"] == []


async def test_delete_linked_line_keeps_item_and_clears_real_price(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="40.00", vat_rate_percent="21.00")
    line = await InvoiceLineFactory.create_async(
        invoice_id=invoice.id,
        price_without_vat="40.00",
    )
    await seed_session.commit()

    item = await _create_budget_item(client)
    linked = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id, "invoice_line_id": line.id},
    )
    assert linked.status_code == 200
    assert linked.json()["real_price"] is not None

    deleted_line = await client.delete(f"/lines/{line.id}")
    assert deleted_line.status_code == 200

    remaining = await _budget_item_from_list(client, item["id"])
    assert remaining is not None
    assert remaining["links"] == []
    assert remaining["real_price"] is None


async def test_delete_header_linked_invoice_keeps_budget_item_without_link(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice = await InvoiceFactory.create_async(price_without_vat="80.00")
    await seed_session.commit()

    item = await _create_budget_item(client)
    linked = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id},
    )
    assert linked.status_code == 200
    assert len(linked.json()["links"]) == 1

    deleted = await client.delete(f"/invoices/{invoice.id}")
    assert deleted.status_code == 204

    remaining = await _budget_item_from_list(client, item["id"])
    assert remaining is not None
    assert remaining["links"] == []
    assert remaining["real_price"] is None


async def test_delete_budget_item_removed_from_list(client: AsyncClient) -> None:
    item = await _create_budget_item(client, name="Temporary")
    item_id = item["id"]

    deleted = await client.delete(f"/budget/items/{item_id}")
    assert deleted.status_code == 204

    assert await _budget_item_from_list(client, item_id) is None


async def test_patch_budget_item_does_not_change_linked_invoice_category(
    client: AsyncClient,
    seed_session: AsyncSession,
) -> None:
    invoice_category = "materials"
    invoice = await InvoiceFactory.create_async(
        category=invoice_category,
        price_without_vat="60.00",
    )
    await seed_session.commit()

    item = await _create_budget_item(client, category="Projekt a povolení")
    linked = await client.post(
        f"/budget/items/{item['id']}/links",
        json={"invoice_id": invoice.id},
    )
    assert linked.status_code == 200

    patched = await client.patch(
        f"/budget/items/{item['id']}",
        json={
            "category": "Zemní práce",
            "planned_price": "999999.99",
        },
    )
    assert patched.status_code == 200
    assert patched.json()["category"] == "Zemní práce"
    assert patched.json()["planned_price"] == "999999.99"

    fetched = await client.get(f"/invoices/{invoice.id}")
    assert fetched.status_code == 200
    assert fetched.json()["category"] == invoice_category
