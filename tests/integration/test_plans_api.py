from __future__ import annotations

from collections.abc import AsyncGenerator
from pathlib import Path

import pytest
from httpx import AsyncClient
from test_photos_api import _image_bytes

from api.app import app
from api.deps import get_object_storage
from services.object_storage import LocalFilesystemStorage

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
            "width_mm": 180,
            "depth_mm": 90,
            "rotation_deg": 0,
            "facing": 1,
            "hand": "left",
            "height_mm": 300,
        }
    ],
}

SAMPLE_UPPER_BODY = {
    "floor_id": "upper",
    "unit": "mm",
    "grid_mm": 100,
    "lines": [],
    "objects": [],
}


@pytest.fixture()
async def covering_client(client: AsyncClient, tmp_path: Path) -> AsyncGenerator[AsyncClient]:
    """HTTP client with covering storage rooted in a temporary directory."""
    app.dependency_overrides[get_object_storage] = lambda: LocalFilesystemStorage(root=tmp_path)
    yield client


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
    obj = put_body["objects"][0]
    assert obj["kind"] == "socket-single"
    assert obj["width_mm"] == 180
    assert obj["depth_mm"] == 90
    assert obj["height_mm"] == 300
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


async def test_put_ground_overwrites_previous_drawing(client: AsyncClient) -> None:
    first = await client.put("/plans/ground", json=SAMPLE_GROUND_BODY)
    assert first.status_code == 200
    replacement = {
        **SAMPLE_GROUND_BODY,
        "lines": [],
        "objects": [],
    }
    second = await client.put("/plans/ground", json=replacement)
    assert second.status_code == 200
    assert second.json()["lines"] == []
    assert second.json()["objects"] == []

    listed = await client.get("/plans")
    ground = next(s for s in listed.json()["floors"] if s["floor_id"] == "ground")
    assert ground["drawing"] is not None
    assert ground["drawing"]["lines"] == []


async def test_put_upper_roundtrip(client: AsyncClient) -> None:
    await client.put("/plans/ground", json=SAMPLE_GROUND_BODY)
    put = await client.put("/plans/upper", json=SAMPLE_UPPER_BODY)
    assert put.status_code == 200
    assert put.json()["floor_id"] == "upper"
    listed = await client.get("/plans")
    upper = next(s for s in listed.json()["floors"] if s["floor_id"] == "upper")
    assert upper["drawing"] is not None
    assert upper["drawing"]["objects"] == []


async def test_put_overhead_cupboard_roundtrip_depth_and_height(
    client: AsyncClient,
) -> None:
    body = {
        **SAMPLE_GROUND_BODY,
        "objects": [
            {
                "id": "oh-1",
                "kind": "cupboard-overhead",
                "x": 3000,
                "y": 200,
                "width_mm": 600,
                "depth_mm": 350,
                "height_mm": 1400,
                "rotation_deg": 0,
                "facing": 1,
                "hand": "left",
            }
        ],
    }
    put = await client.put("/plans/ground", json=body)
    assert put.status_code == 200
    obj = put.json()["objects"][0]
    assert obj["kind"] == "cupboard-overhead"
    assert obj["depth_mm"] == 350
    assert obj["height_mm"] == 1400
    assert obj["width_mm"] == 600

    listed = await client.get("/plans")
    assert listed.status_code == 200
    ground = next(s for s in listed.json()["floors"] if s["floor_id"] == "ground")
    assert ground["drawing"] is not None
    listed_obj = ground["drawing"]["objects"][0]
    assert listed_obj["width_mm"] == 600
    assert listed_obj["depth_mm"] == 350
    assert listed_obj["height_mm"] == 1400


async def test_put_door_opening_with_thin_depth(client: AsyncClient) -> None:
    body = {
        **SAMPLE_GROUND_BODY,
        "objects": [
            {
                "id": "door-1",
                "kind": "door-opening",
                "x": 2000,
                "y": 1000,
                "width_mm": 900,
                "depth_mm": 50,
                "rotation_deg": 0,
                "facing": 1,
                "hand": "left",
            }
        ],
    }
    response = await client.put("/plans/ground", json=body)
    assert response.status_code == 200
    assert response.json()["objects"][0]["depth_mm"] == 50


async def test_put_tall_cupboard_and_stacked_microwave_roundtrip(
    client: AsyncClient,
) -> None:
    body = {
        **SAMPLE_GROUND_BODY,
        "objects": [
            {
                "id": "tall-1",
                "kind": "cupboard-tall",
                "x": 2000,
                "y": 800,
                "width_mm": 600,
                "depth_mm": 600,
                "rotation_deg": 0,
                "facing": 1,
                "hand": "left",
            },
            {
                "id": "mw-1",
                "kind": "microwave",
                "x": 2000,
                "y": 800,
                "width_mm": 500,
                "depth_mm": 400,
                "height_mm": 1400,
                "rotation_deg": 0,
                "facing": 1,
                "hand": "left",
            },
            {
                "id": "bunk-1",
                "kind": "bunk-bed",
                "x": 4500,
                "y": 1800,
                "width_mm": 900,
                "depth_mm": 2000,
                "rotation_deg": 0,
                "facing": 1,
                "hand": "left",
            },
        ],
    }
    put = await client.put("/plans/ground", json=body)
    assert put.status_code == 200
    kinds = [obj["kind"] for obj in put.json()["objects"]]
    assert kinds == ["cupboard-tall", "microwave", "bunk-bed"]
    microwave = put.json()["objects"][1]
    assert microwave["height_mm"] == 1400
    assert microwave["width_mm"] == 500


async def test_put_unknown_floor_returns_404(client: AsyncClient) -> None:
    response = await client.put("/plans/attic", json=SAMPLE_GROUND_BODY)
    assert response.status_code == 404


async def test_put_invalid_kind_returns_422(client: AsyncClient) -> None:
    bad_object = {**SAMPLE_GROUND_BODY["objects"][0], "kind": "hoverboard"}
    body = {**SAMPLE_GROUND_BODY, "objects": [bad_object]}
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


async def test_put_ground_room_roundtrip(client: AsyncClient) -> None:
    body = {
        **SAMPLE_GROUND_BODY,
        "rooms": [
            {
                "id": "room-living",
                "name": "Living room",
                "seed_x": 1200.5,
                "seed_y": 800.25,
                "covering_id": None,
            }
        ],
    }
    put = await client.put("/plans/ground", json=body)
    assert put.status_code == 200
    rooms = put.json()["rooms"]
    assert len(rooms) == 1
    room = rooms[0]
    assert room["id"] == "room-living"
    assert room["name"] == "Living room"
    assert room["seed_x"] == 1200.5
    assert room["seed_y"] == 800.25
    assert room["covering_id"] is None

    listed = await client.get("/plans")
    assert listed.status_code == 200
    ground = next(slot for slot in listed.json()["floors"] if slot["floor_id"] == "ground")
    assert ground["drawing"] is not None
    listed_rooms = ground["drawing"]["rooms"]
    assert len(listed_rooms) == 1
    assert listed_rooms[0]["id"] == "room-living"
    assert listed_rooms[0]["covering_id"] is None


async def test_put_room_with_uploaded_covering_id_roundtrip(
    covering_client: AsyncClient,
) -> None:
    client = covering_client
    image = _image_bytes()
    files = {"file": ("oak.jpg", image, "image/jpeg")}
    covering = await client.post(
        "/floor-coverings",
        data={"name": "Oak plank"},
        files=files,
    )
    assert covering.status_code == 201
    covering_id = covering.json()["id"]

    body = {
        **SAMPLE_GROUND_BODY,
        "rooms": [
            {
                "id": "room-kitchen",
                "name": "Kitchen",
                "seed_x": 400.0,
                "seed_y": 200.0,
                "covering_id": covering_id,
            }
        ],
    }
    put = await client.put("/plans/ground", json=body)
    assert put.status_code == 200
    rooms = put.json()["rooms"]
    assert len(rooms) == 1
    assert rooms[0]["covering_id"] == covering_id

    listed = await client.get("/plans")
    ground = next(slot for slot in listed.json()["floors"] if slot["floor_id"] == "ground")
    assert ground["drawing"]["rooms"][0]["covering_id"] == covering_id


async def test_put_omitting_rooms_returns_empty_list(client: AsyncClient) -> None:
    put = await client.put("/plans/ground", json=SAMPLE_GROUND_BODY)
    assert put.status_code == 200
    assert put.json()["rooms"] == []

    listed = await client.get("/plans")
    ground = next(slot for slot in listed.json()["floors"] if slot["floor_id"] == "ground")
    assert ground["drawing"] is not None
    assert ground["drawing"]["rooms"] == []


async def test_put_invalid_covering_id_returns_422(client: AsyncClient) -> None:
    for covering_id in (0, -1):
        body = {
            **SAMPLE_GROUND_BODY,
            "rooms": [
                {
                    "id": "room-bad",
                    "name": "Bad covering",
                    "seed_x": 100.0,
                    "seed_y": 100.0,
                    "covering_id": covering_id,
                }
            ],
        }
        response = await client.put("/plans/ground", json=body)
        assert response.status_code == 422
