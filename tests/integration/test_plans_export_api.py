from __future__ import annotations

import json
from pathlib import Path

from httpx import AsyncClient

from models.plan import SavePlanDrawing
from services.plan_export_dimensions import collect_dimension_segments

_FIXTURE_PATH = (
    Path(__file__).resolve().parent.parent / "fixtures" / "plan_ground_simplified.json"
)

_MINIMAL_UPPER_EXPORT_BODY = {
    "floor_id": "upper",
    "unit": "mm",
    "grid_mm": 100,
    "lines": [
        {
            "id": "wall-top",
            "x1": 90,
            "y1": 90,
            "x2": 1090,
            "y2": 90,
            "thickness_mm": 180,
        },
        {
            "id": "wall-right",
            "x1": 1090,
            "y1": 90,
            "x2": 1090,
            "y2": 890,
            "thickness_mm": 180,
        },
        {
            "id": "wall-bottom",
            "x1": 1090,
            "y1": 890,
            "x2": 90,
            "y2": 890,
            "thickness_mm": 180,
        },
        {
            "id": "wall-left",
            "x1": 90,
            "y1": 890,
            "x2": 90,
            "y2": 90,
            "thickness_mm": 180,
        },
    ],
    "objects": [],
}


def _ground_fixture_body() -> dict:
    return json.loads(_FIXTURE_PATH.read_text(encoding="utf-8"))


async def test_export_empty_ground_returns_404(client: AsyncClient) -> None:
    response = await client.get("/plans/ground/export.pdf")
    assert response.status_code == 404


async def test_export_ground_after_fixture_put_returns_pdf(client: AsyncClient) -> None:
    put = await client.put("/plans/ground", json=_ground_fixture_body())
    assert put.status_code == 200

    response = await client.get("/plans/ground/export.pdf")
    assert response.status_code == 200
    assert response.headers.get("content-type") == "application/pdf"
    assert response.content.startswith(b"%PDF")


async def test_export_unknown_floor_returns_404(client: AsyncClient) -> None:
    response = await client.get("/plans/attic/export.pdf")
    assert response.status_code == 404


async def test_export_upper_when_upper_saved_returns_pdf(client: AsyncClient) -> None:
    put = await client.put("/plans/upper", json=_MINIMAL_UPPER_EXPORT_BODY)
    assert put.status_code == 200

    response = await client.get("/plans/upper/export.pdf")
    assert response.status_code == 200
    assert response.headers.get("content-type") == "application/pdf"
    assert response.content.startswith(b"%PDF")


async def test_export_ground_outer_dimensions(client: AsyncClient) -> None:
    put = await client.put("/plans/ground", json=_ground_fixture_body())
    assert put.status_code == 200

    export = await client.get("/plans/ground/export.pdf")
    assert export.status_code == 200
    assert export.content.startswith(b"%PDF")

    drawing = SavePlanDrawing.model_validate(put.json())
    outer_by_orientation = {
        segment.orientation: segment
        for segment in collect_dimension_segments(drawing)
        if segment.kind == "outer" and segment.orientation is not None
    }
    assert outer_by_orientation["width"].length_mm == 11460
    assert outer_by_orientation["depth"].length_mm == 8680
    assert outer_by_orientation["width"].label == "11460 mm"
    assert outer_by_orientation["depth"].label == "8680 mm"

    for segment in collect_dimension_segments(drawing):
        assert segment.label.endswith(" mm"), segment.label
        assert not segment.label.endswith(" m")