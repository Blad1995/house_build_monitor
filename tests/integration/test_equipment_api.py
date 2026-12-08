from __future__ import annotations

from httpx import AsyncClient


async def test_post_kitchen_trouba_then_get_price_is_decimal_string(client: AsyncClient) -> None:
    created = await client.post(
        "/equipment",
        json={
            "room": "Kitchen",
            "name": "Multifunkční pyrolytická trouba De Dietrich DOR7586BB",
            "website": "https://www.kubasta-elektro.cz/trouba",
            "price": "49990",
            "status": "shortlist",
            "item_type": "Trouba",
        },
    )
    assert created.status_code == 201
    body = created.json()
    equipment_id = body["id"]
    assert body["room"] == "Kitchen"
    assert body["item_type"] == "Trouba"
    assert body["price"] == "49990.00"
    assert isinstance(body["price"], str)

    fetched = await client.get(f"/equipment/{equipment_id}")
    assert fetched.status_code == 200
    assert fetched.json()["price"] == "49990.00"


async def test_post_status_bought_succeeds(client: AsyncClient) -> None:
    response = await client.post(
        "/equipment",
        json={
            "room": "Living room",
            "name": "COREtec SurPlus Elegance Oak 73",
            "status": "bought",
            "price": "941.00",
        },
    )
    assert response.status_code == 201
    assert response.json()["status"] == "bought"


async def test_post_blank_name_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/equipment",
        json={
            "room": "Kitchen",
            "name": "   ",
            "status": "idea",
        },
    )
    assert response.status_code == 422


async def test_list_filter_room_and_item_type(client: AsyncClient) -> None:
    fridge_a = await client.post(
        "/equipment",
        json={
            "room": "Kitchen",
            "name": "Fridge A",
            "status": "shortlist",
            "item_type": "Lednice",
        },
    )
    assert fridge_a.status_code == 201
    fridge_b = await client.post(
        "/equipment",
        json={
            "room": "Kitchen",
            "name": "Fridge B",
            "status": "favorite",
            "item_type": "Lednice",
        },
    )
    assert fridge_b.status_code == 201
    oven = await client.post(
        "/equipment",
        json={
            "room": "Kitchen",
            "name": "Oven X",
            "status": "idea",
            "item_type": "Trouba",
        },
    )
    assert oven.status_code == 201

    listed = await client.get(
        "/equipment",
        params={"room": "Kitchen", "item_type": "Lednice"},
    )
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 2
    names = {row["name"] for row in rows}
    assert names == {"Fridge A", "Fridge B"}
    assert all(row["item_type"] == "Lednice" for row in rows)
    assert all(row["room"] == "Kitchen" for row in rows)


async def test_patch_rejected_delete_then_get_404(client: AsyncClient) -> None:
    created = await client.post(
        "/equipment",
        json={
            "room": "Office",
            "name": "Test item",
            "status": "idea",
        },
    )
    assert created.status_code == 201
    equipment_id = created.json()["id"]

    patched = await client.patch(
        f"/equipment/{equipment_id}",
        json={"status": "rejected"},
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "rejected"

    deleted = await client.delete(f"/equipment/{equipment_id}")
    assert deleted.status_code == 204

    missing = await client.get(f"/equipment/{equipment_id}")
    assert missing.status_code == 404
