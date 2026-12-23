from __future__ import annotations

from httpx import AsyncClient

SAMPLE_GROUND_BODY = {
    "floor_id": "ground",
    "unit": "mm",
    "grid_mm": 100,
    "lines": [
        {
            "id": "wall-1",
            "x1": 0,
            "y1": 0,
            "x2": 6600,
            "y2": 0,
            "thickness_mm": 220,
        }
    ],
    "objects": [
        {
            "id": "soc-1",
            "kind": "socket-single",
            "x": 1000,
            "y": 500,
            "width_mm": 100,
            "depth_mm": 100,
            "rotation_deg": 0,
            "facing": 1,
            "hand": "left",
            "height_mm": 300,
        }
    ],
}


async def test_get_plans_returns_ground_and_upper_with_null_drawings(
    client: AsyncClient,
) -> None:
    response = await client.get("/plans")
    assert response.status_code == 200
    body = response.json()
    assert len(body["floors"]) == 2
    floor_ids = [slot["floor_id"] for slot in body["floors"]]
    assert floor_ids == ["ground", "upper"]
    for slot in body["floors"]:
        assert slot["drawing"] is None
        assert slot["updated_at"] is None


async def test_put_ground_wall_roundtrip(client: AsyncClient) -> None:
    put = await client.put("/plans/ground", json=SAMPLE_GROUND_BODY)
    assert put.status_code == 200
    put_body = put.json()
    assert put_body["floor_id"] == "ground"
    assert len(put_body["lines"]) == 1
    assert put_body["lines"][0]["id"] == "wall-1"
    assert len(put_body["objects"]) == 1
    assert put_body["objects"][0]["kind"] == "socket-single"
    assert put_body["objects"][0]["height_mm"] == 300
    assert put_body["updated_at"] is not None

    listed = await client.get("/plans")
    assert listed.status_code == 200
    floors = listed.json()["floors"]
    ground_slot = next(s for s in floors if s["floor_id"] == "ground")
    assert ground_slot["drawing"] is not None
    assert ground_slot["drawing"]["lines"][0]["x2"] == 6600
    assert ground_slot["updated_at"] is not None
    upper_slot = next(s for s in floors if s["floor_id"] == "upper")
    assert upper_slot["drawing"] is None


async def test_put_unknown_floor_returns_404(client: AsyncClient) -> None:
    response = await client.put("/plans/attic", json=SAMPLE_GROUND_BODY)
    assert response.status_code == 404


async def test_put_invalid_kind_returns_422(client: AsyncClient) -> None:
    body = {**SAMPLE_GROUND_BODY, "objects": [{**SAMPLE_GROUND_BODY["objects"][0], "kind": "hoverboard"}]}
    response = await client.put("/plans/ground", json=body)
    assert response.status_code == 422


async def test_put_floor_id_mismatch_returns_422(client: AsyncClient) -> None:
    body = {**SAMPLE_GROUND_BODY, "floor_id": "upper"}
    response = await client.put("/plans/ground", json=body)
    assert response.status_code == 422


async def test_put_invalid_line_length_returns_422(client: AsyncClient) -> None:
    body = {
        **SAMPLE_GROUND_BODY,
        "lines": [
            {
                "id": "short",
                "x1": 0,
                "y1": 0,
                "x2": 0,
                "y2": 0,
                "thickness_mm": 220,
            }
        ],
        "objects": [],
    }
    response = await client.put("/plans/ground", json=body)
    assert response.status_code == 422