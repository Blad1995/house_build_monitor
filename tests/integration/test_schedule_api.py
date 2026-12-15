from __future__ import annotations

from httpx import AsyncClient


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


async def _create_phase(
    client: AsyncClient,
    *,
    name: str = "Foundation",
    planned_start: str = "2026-01-01",
    planned_end: str = "2026-01-31",
    sort_order: int | None = None,
) -> dict:
    body: dict = {
        "name": name,
        "planned_start": planned_start,
        "planned_end": planned_end,
    }
    if sort_order is not None:
        body["sort_order"] = sort_order
    response = await client.post("/schedule/phases", json=body)
    assert response.status_code == 201
    return response.json()


async def _create_trade(
    client: AsyncClient,
    phase_id: int,
    *,
    name: str = "Excavation",
    planned_start: str = "2026-01-01",
    planned_end: str = "2026-01-15",
    sort_order: int | None = None,
) -> dict:
    body: dict = {
        "name": name,
        "planned_start": planned_start,
        "planned_end": planned_end,
    }
    if sort_order is not None:
        body["sort_order"] = sort_order
    response = await client.post(f"/schedule/phases/{phase_id}/trades", json=body)
    assert response.status_code == 201
    return response.json()


def _phase_from_schedule(schedule: dict, phase_id: int) -> dict | None:
    for phase in schedule["phases"]:
        if phase["id"] == phase_id:
            return phase
    return None


async def test_create_phase_not_started_empty_lists_visible_on_get_schedule(
    client: AsyncClient,
) -> None:
    created = await _create_phase(client, name="Shell")
    assert created["status"] == "not_started"
    assert created["trades"] == []
    assert created["budget_links"] == []

    listed = await client.get("/schedule")
    assert listed.status_code == 200
    phase = _phase_from_schedule(listed.json(), created["id"])
    assert phase is not None
    assert phase["name"] == "Shell"
    assert phase["status"] == "not_started"
    assert phase["trades"] == []
    assert phase["budget_links"] == []


async def test_second_phase_without_sort_order_sorts_after_first(client: AsyncClient) -> None:
    first = await _create_phase(client, name="First phase", sort_order=0)
    second = await _create_phase(client, name="Second phase")

    assert second["sort_order"] == 1

    listed = await client.get("/schedule")
    assert listed.status_code == 200
    names = [phase["name"] for phase in listed.json()["phases"]]
    assert names == ["First phase", "Second phase"]
    assert listed.json()["phases"][0]["id"] == first["id"]
    assert listed.json()["phases"][1]["id"] == second["id"]


async def test_planned_end_before_planned_start_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/schedule/phases",
        json={
            "name": "Bad dates",
            "planned_start": "2026-02-01",
            "planned_end": "2026-01-01",
        },
    )
    assert response.status_code == 422


async def test_create_trade_on_phase_and_missing_phase_returns_404(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    trade = await _create_trade(client, phase["id"], name="Concrete pour")
    assert trade["phase_id"] == phase["id"]
    assert trade["name"] == "Concrete pour"

    missing = await client.post(
        "/schedule/phases/99999/trades",
        json={
            "name": "Ghost trade",
            "planned_start": "2026-01-01",
            "planned_end": "2026-01-10",
        },
    )
    assert missing.status_code == 404


async def test_trades_sort_by_sort_order_inside_phase(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    later = await _create_trade(
        client,
        phase["id"],
        name="Later trade",
        sort_order=2,
    )
    earlier = await _create_trade(
        client,
        phase["id"],
        name="Earlier trade",
        sort_order=0,
    )

    listed = await client.get("/schedule")
    assert listed.status_code == 200
    loaded = _phase_from_schedule(listed.json(), phase["id"])
    assert loaded is not None
    trade_names = [trade["name"] for trade in loaded["trades"]]
    assert trade_names == ["Earlier trade", "Later trade"]
    assert loaded["trades"][0]["id"] == earlier["id"]
    assert loaded["trades"][1]["id"] == later["id"]


async def test_patch_sets_status_done_and_both_actual_dates(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    patched = await client.patch(
        f"/schedule/phases/{phase['id']}",
        json={
            "status": "done",
            "actual_start": "2026-01-05",
            "actual_end": "2026-01-28",
        },
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["status"] == "done"
    assert body["actual_start"] == "2026-01-05"
    assert body["actual_end"] == "2026-01-28"


async def test_actual_end_before_actual_start_returns_422(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    response = await client.patch(
        f"/schedule/phases/{phase['id']}",
        json={
            "actual_start": "2026-01-20",
            "actual_end": "2026-01-10",
        },
    )
    assert response.status_code == 422


async def test_patch_with_only_actual_start_returns_200(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    patched = await client.patch(
        f"/schedule/phases/{phase['id']}",
        json={"actual_start": "2026-01-07"},
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["actual_start"] == "2026-01-07"
    assert body["actual_end"] is None


async def test_link_budget_to_phase_and_trade_names_on_get_schedule(client: AsyncClient) -> None:
    phase = await _create_phase(client, name="Envelope")
    trade = await _create_trade(client, phase["id"], name="Windows")
    phase_budget = await _create_budget_item(client, name="Envelope budget")
    trade_budget = await _create_budget_item(client, name="Windows budget")

    link_phase = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": phase_budget["id"]},
    )
    assert link_phase.status_code == 200
    phase_body = link_phase.json()
    assert len(phase_body["budget_links"]) == 1
    assert phase_body["budget_links"][0] == {
        "budget_item_id": phase_budget["id"],
        "name": "Envelope budget",
    }

    link_trade = await client.post(
        f"/schedule/trades/{trade['id']}/budget-links",
        json={"budget_item_id": trade_budget["id"]},
    )
    assert link_trade.status_code == 200
    trade_body = link_trade.json()
    assert len(trade_body["budget_links"]) == 1
    assert trade_body["budget_links"][0] == {
        "budget_item_id": trade_budget["id"],
        "name": "Windows budget",
    }

    listed = await client.get("/schedule")
    assert listed.status_code == 200
    loaded = _phase_from_schedule(listed.json(), phase["id"])
    assert loaded is not None
    assert len(loaded["budget_links"]) == 1
    assert loaded["budget_links"][0]["name"] == "Envelope budget"
    assert len(loaded["trades"]) == 1
    assert loaded["trades"][0]["budget_links"][0]["name"] == "Windows budget"


async def test_unlink_budget_from_phase_returns_empty_budget_links(
    client: AsyncClient,
) -> None:
    phase = await _create_phase(client, name="Phase to unlink")
    budget_item = await _create_budget_item(client, name="Linked budget")

    linked = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": budget_item["id"]},
    )
    assert linked.status_code == 200
    assert len(linked.json()["budget_links"]) == 1

    unlinked = await client.delete(
        f"/schedule/phases/{phase['id']}/budget-links/{budget_item['id']}",
    )
    assert unlinked.status_code == 200
    assert unlinked.json()["budget_links"] == []


async def test_unlink_budget_from_trade_returns_empty_budget_links(
    client: AsyncClient,
) -> None:
    phase = await _create_phase(client)
    trade = await _create_trade(client, phase["id"], name="Trade to unlink")
    budget_item = await _create_budget_item(client, name="Trade linked budget")

    linked = await client.post(
        f"/schedule/trades/{trade['id']}/budget-links",
        json={"budget_item_id": budget_item["id"]},
    )
    assert linked.status_code == 200
    assert len(linked.json()["budget_links"]) == 1

    unlinked = await client.delete(
        f"/schedule/trades/{trade['id']}/budget-links/{budget_item['id']}",
    )
    assert unlinked.status_code == 200
    assert unlinked.json()["budget_links"] == []


async def test_delete_phase_budget_link_never_created_returns_404_phase_remains(
    client: AsyncClient,
) -> None:
    phase = await _create_phase(client, name="Survives missing unlink")
    budget_item = await _create_budget_item(client, name="Never linked to phase")

    response = await client.delete(
        f"/schedule/phases/{phase['id']}/budget-links/{budget_item['id']}",
    )
    assert response.status_code == 404

    listed = await client.get("/schedule")
    assert listed.status_code == 200
    loaded = _phase_from_schedule(listed.json(), phase["id"])
    assert loaded is not None
    assert loaded["name"] == "Survives missing unlink"
    assert loaded["budget_links"] == []


async def test_delete_trade_budget_link_never_created_returns_404(
    client: AsyncClient,
) -> None:
    phase = await _create_phase(client)
    trade = await _create_trade(client, phase["id"], name="Keeps trade")
    budget_item = await _create_budget_item(client, name="Never linked to trade")

    response = await client.delete(
        f"/schedule/trades/{trade['id']}/budget-links/{budget_item['id']}",
    )
    assert response.status_code == 404


async def test_duplicate_budget_link_returns_409(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    budget_item = await _create_budget_item(client, name="Linked once")

    first = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": budget_item["id"]},
    )
    assert first.status_code == 200

    duplicate = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": budget_item["id"]},
    )
    assert duplicate.status_code == 409


async def test_missing_budget_item_id_returns_404(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    response = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": 99999},
    )
    assert response.status_code == 404


async def test_schedule_links_do_not_set_budget_real_price(client: AsyncClient) -> None:
    phase = await _create_phase(client)
    trade = await _create_trade(client, phase["id"])
    phase_budget = await _create_budget_item(client, name="Phase-only link")
    trade_budget = await _create_budget_item(client, name="Trade-only link")

    assert (
        await client.post(
            f"/schedule/phases/{phase['id']}/budget-links",
            json={"budget_item_id": phase_budget["id"]},
        )
    ).status_code == 200
    assert (
        await client.post(
            f"/schedule/trades/{trade['id']}/budget-links",
            json={"budget_item_id": trade_budget["id"]},
        )
    ).status_code == 200

    listed = await client.get("/budget/items")
    assert listed.status_code == 200
    by_id = {item["id"]: item for item in listed.json()["items"]}
    assert by_id[phase_budget["id"]]["real_price"] is None
    assert by_id[trade_budget["id"]]["real_price"] is None


async def test_delete_budget_item_phase_remains_link_gone(client: AsyncClient) -> None:
    phase = await _create_phase(client, name="Keeps phase")
    budget_item = await _create_budget_item(client, name="To delete")
    linked = await client.post(
        f"/schedule/phases/{phase['id']}/budget-links",
        json={"budget_item_id": budget_item["id"]},
    )
    assert linked.status_code == 200

    deleted = await client.delete(f"/budget/items/{budget_item['id']}")
    assert deleted.status_code == 204

    schedule = await client.get("/schedule")
    assert schedule.status_code == 200
    loaded = _phase_from_schedule(schedule.json(), phase["id"])
    assert loaded is not None
    assert loaded["name"] == "Keeps phase"
    assert loaded["budget_links"] == []


async def test_delete_phase_removes_nested_trade(client: AsyncClient) -> None:
    phase = await _create_phase(client, name="Temporary shell")
    trade = await _create_trade(client, phase["id"], name="Nested trade")

    deleted = await client.delete(f"/schedule/phases/{phase['id']}")
    assert deleted.status_code == 204

    schedule = await client.get("/schedule")
    assert schedule.status_code == 200
    assert _phase_from_schedule(schedule.json(), phase["id"]) is None

    trade_still_there = any(
        t["id"] == trade["id"] for p in schedule.json()["phases"] for t in p["trades"]
    )
    assert not trade_still_there
