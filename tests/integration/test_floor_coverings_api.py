from __future__ import annotations

from collections.abc import AsyncGenerator
from pathlib import Path, PurePosixPath

import pytest
from httpx import AsyncClient
from test_photos_api import _image_bytes

from api.app import app
from api.deps import get_object_storage
from services.object_storage import LocalFilesystemStorage
from settings import get_settings


def _storage_path(root: Path, key: str) -> Path:
    return root.joinpath(*PurePosixPath(key).parts)


def _stored_files(root: Path) -> list[Path]:
    return sorted(path for path in root.rglob("*") if path.is_file())


async def _post_covering(
    client: AsyncClient,
    image: bytes,
    *,
    filename: str = "oak.jpg",
    content_type: str = "image/jpeg",
    data: dict[str, str | int] | None = None,
) -> object:
    files = {"file": (filename, image, content_type)}
    form = data or {}
    return await client.post("/floor-coverings", data=form, files=files)


@pytest.fixture()
async def covering_client(client: AsyncClient, tmp_path: Path) -> AsyncGenerator[AsyncClient]:
    """HTTP client with covering storage rooted in a temporary directory."""
    app.dependency_overrides[get_object_storage] = lambda: LocalFilesystemStorage(root=tmp_path)
    yield client


async def test_jpeg_upload_list_get_and_image_bytes(covering_client: AsyncClient) -> None:
    client = covering_client
    original = _image_bytes(fmt="JPEG")
    created = await _post_covering(client, original, data={"name": "Oak plank"})
    assert created.status_code == 201
    body = created.json()
    assert body["name"] == "Oak plank"
    assert body["content_type"] == "image/jpeg"
    assert body["tile_width_mm"] == 1200
    assert body["tile_height_mm"] == 200
    assert "original_key" not in body
    covering_id = body["id"]

    listed = await client.get("/floor-coverings")
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 1
    assert rows[0]["id"] == covering_id
    assert rows[0]["name"] == "Oak plank"
    assert "original_key" not in rows[0]

    detail = await client.get(f"/floor-coverings/{covering_id}")
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["id"] == covering_id
    assert detail_body["name"] == "Oak plank"
    assert detail_body["tile_width_mm"] == 1200
    assert detail_body["tile_height_mm"] == 200
    assert "original_key" not in detail_body

    image = await client.get(f"/floor-coverings/{covering_id}/image")
    assert image.status_code == 200
    assert image.headers["content-type"].startswith("image/jpeg")
    assert image.content == original


async def test_list_newest_first(covering_client: AsyncClient) -> None:
    client = covering_client
    first = await _post_covering(client, _image_bytes(), data={"name": "Oak"})
    second = await _post_covering(client, _image_bytes(), data={"name": "Pine"})
    assert first.status_code == 201
    assert second.status_code == 201

    listed = await client.get("/floor-coverings")
    assert listed.status_code == 200
    names = [row["name"] for row in listed.json()]
    assert names == ["Pine", "Oak"]


async def test_png_and_webp_uploads(covering_client: AsyncClient) -> None:
    client = covering_client
    png_bytes = _image_bytes(fmt="PNG")
    png = await _post_covering(
        client,
        png_bytes,
        filename="herringbone.png",
        content_type="image/png",
        data={"name": "PNG herringbone"},
    )
    assert png.status_code == 201
    png_body = png.json()
    assert png_body["content_type"] == "image/png"
    png_id = png_body["id"]

    png_image = await client.get(f"/floor-coverings/{png_id}/image")
    assert png_image.status_code == 200
    assert png_image.headers["content-type"].startswith("image/png")
    assert png_image.content == png_bytes

    webp_bytes = _image_bytes(fmt="WEBP")
    webp = await _post_covering(
        client,
        webp_bytes,
        filename="vinyl.webp",
        content_type="image/webp",
        data={"name": "WebP vinyl"},
    )
    assert webp.status_code == 201
    webp_body = webp.json()
    assert webp_body["content_type"] == "image/webp"
    webp_id = webp_body["id"]

    webp_image = await client.get(f"/floor-coverings/{webp_id}/image")
    assert webp_image.status_code == 200
    assert webp_image.headers["content-type"].startswith("image/webp")
    assert webp_image.content == webp_bytes


async def test_patch_one_tile_dimension_leaves_the_other(
    covering_client: AsyncClient,
) -> None:
    client = covering_client
    created = await _post_covering(client, _image_bytes(), data={"name": "Oak"})
    assert created.status_code == 201
    covering_id = created.json()["id"]
    assert created.json()["tile_width_mm"] == 1200
    assert created.json()["tile_height_mm"] == 200

    patched_width = await client.patch(
        f"/floor-coverings/{covering_id}",
        json={"tile_width_mm": 1500},
    )
    assert patched_width.status_code == 200
    assert patched_width.json()["tile_width_mm"] == 1500
    assert patched_width.json()["tile_height_mm"] == 200

    patched_height = await client.patch(
        f"/floor-coverings/{covering_id}",
        json={"tile_height_mm": 250},
    )
    assert patched_height.status_code == 200
    assert patched_height.json()["tile_width_mm"] == 1500
    assert patched_height.json()["tile_height_mm"] == 250


async def test_patch_name_and_tile_sizes(covering_client: AsyncClient) -> None:
    client = covering_client
    created = await _post_covering(client, _image_bytes(), data={"name": "Oak"})
    assert created.status_code == 201
    covering_id = created.json()["id"]

    patched = await client.patch(
        f"/floor-coverings/{covering_id}",
        json={"name": "White oak", "tile_width_mm": 800, "tile_height_mm": 150},
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["name"] == "White oak"
    assert body["tile_width_mm"] == 800
    assert body["tile_height_mm"] == 150

    detail = await client.get(f"/floor-coverings/{covering_id}")
    assert detail.status_code == 200
    assert detail.json()["name"] == "White oak"
    assert detail.json()["tile_width_mm"] == 800
    assert detail.json()["tile_height_mm"] == 150


async def test_delete_removes_row_and_stored_image(
    covering_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = covering_client
    original = _image_bytes()
    created = await _post_covering(client, original, data={"name": "Delete me"})
    assert created.status_code == 201
    covering_id = created.json()["id"]
    stored_key = f"floor-coverings/{covering_id}-original.jpg"
    stored_path = _storage_path(tmp_path, stored_key)
    assert stored_path.is_file()
    assert stored_path.read_bytes() == original

    removed = await client.delete(f"/floor-coverings/{covering_id}")
    assert removed.status_code == 204
    assert (await client.get(f"/floor-coverings/{covering_id}")).status_code == 404
    assert (await client.get(f"/floor-coverings/{covering_id}/image")).status_code == 404
    assert not stored_path.exists()
    assert _stored_files(tmp_path) == []


async def test_rejects_text_file_and_oversized_upload(
    covering_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = covering_client
    rejected = await _post_covering(
        client,
        b"not an image",
        filename="notes.txt",
        content_type="text/plain",
    )
    assert rejected.status_code == 415

    get_settings.cache_clear()
    monkeypatch.setenv("HOUSE_BUILD_MONITOR_MEDIA_MAX_BYTES", "50")
    get_settings.cache_clear()
    large = _image_bytes(size=(200, 200))
    too_big = await _post_covering(client, large, data={"name": "Huge"})
    assert too_big.status_code == 413
    get_settings.cache_clear()


async def test_missing_covering_returns_404(covering_client: AsyncClient) -> None:
    client = covering_client
    missing_id = 999_999
    assert (await client.get(f"/floor-coverings/{missing_id}")).status_code == 404
    assert (await client.get(f"/floor-coverings/{missing_id}/image")).status_code == 404
    patched = await client.patch(
        f"/floor-coverings/{missing_id}",
        json={"name": "Missing"},
    )
    assert patched.status_code == 404
    assert (await client.delete(f"/floor-coverings/{missing_id}")).status_code == 404


async def test_name_from_filename_stem_when_form_name_omitted(
    covering_client: AsyncClient,
) -> None:
    client = covering_client
    created = await _post_covering(
        client,
        _image_bytes(),
        filename="oak-plank.jpg",
    )
    assert created.status_code == 201
    assert created.json()["name"] == "oak-plank"


async def test_blank_name_returns_422(covering_client: AsyncClient) -> None:
    client = covering_client
    response = await _post_covering(
        client,
        _image_bytes(),
        data={"name": "   "},
    )
    assert response.status_code == 422


async def test_invalid_tile_size_on_patch_returns_422(covering_client: AsyncClient) -> None:
    client = covering_client
    created = await _post_covering(client, _image_bytes(), data={"name": "Oak"})
    assert created.status_code == 201
    covering_id = created.json()["id"]

    too_small = await client.patch(
        f"/floor-coverings/{covering_id}",
        json={"tile_width_mm": 1},
    )
    assert too_small.status_code == 422

    too_large = await client.patch(
        f"/floor-coverings/{covering_id}",
        json={"tile_height_mm": 10_001},
    )
    assert too_large.status_code == 422
