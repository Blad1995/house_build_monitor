from __future__ import annotations

import asyncio
import threading
from collections.abc import AsyncGenerator
from io import BytesIO
from pathlib import Path, PurePosixPath

import pytest
from httpx import AsyncClient
from PIL import Image
from test_schedule_api import _create_phase, _create_trade

from api.app import app
from api.deps import get_object_storage
from services.object_storage import LocalFilesystemStorage
from services.photos import _photo_key, encode_display_jpeg, storage_slug
from settings import get_settings


def _image_bytes(*, fmt: str = "JPEG", size: tuple[int, int] = (32, 24)) -> bytes:
    buffer = BytesIO()
    Image.new("RGB", size, color=(120, 80, 40)).save(buffer, format=fmt)
    return buffer.getvalue()


def _jpeg_with_exif_orientation(*, size: tuple[int, int], orientation: int) -> bytes:
    image = Image.new("RGB", size, color=(120, 80, 40))
    exif = Image.Exif()
    exif[0x0112] = orientation
    buffer = BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    return buffer.getvalue()


async def _post_photo(
    client: AsyncClient,
    image: bytes,
    *,
    filename: str = "site.jpg",
    content_type: str = "image/jpeg",
    data: dict[str, str | int] | None = None,
) -> object:
    files = {"file": (filename, image, content_type)}
    form = data or {}
    return await client.post("/photos", data=form, files=files)


@pytest.fixture()
async def photo_client(client: AsyncClient, tmp_path: Path) -> AsyncGenerator[AsyncClient]:
    """HTTP client with photo storage rooted in a temporary directory."""
    app.dependency_overrides[get_object_storage] = lambda: LocalFilesystemStorage(root=tmp_path)
    yield client


async def test_jpeg_upload_display_list_and_original(photo_client: AsyncClient) -> None:
    client = photo_client
    original = _image_bytes(fmt="JPEG")
    created = await _post_photo(client, original, data={"name": "Facade progress"})
    assert created.status_code == 201
    body = created.json()
    assert body["name"] == "Facade progress"
    photo_id = body["id"]

    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 200
    assert display.headers["content-type"].startswith("image/jpeg")
    assert len(display.content) > 0

    file_response = await client.get(f"/photos/{photo_id}/file")
    assert file_response.status_code == 200
    assert file_response.content == original

    listed = await client.get("/photos")
    assert listed.status_code == 200
    names = [row["name"] for row in listed.json()]
    assert "Facade progress" in names


async def test_display_jpeg_is_derived_and_not_stored(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    original = _image_bytes(fmt="JPEG", size=(2000, 1000))
    created = await _post_photo(client, original, data={"name": "Wide facade"})
    assert created.status_code == 201
    body = created.json()
    photo_id = body["id"]
    assert body["display_width"] == 1600
    assert body["display_height"] == 800

    stored = _stored_files(tmp_path)
    assert len(stored) == 1
    assert stored[0].name == f"{photo_id}-original.jpg"
    assert stored[0].read_bytes() == original

    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 200
    assert display.headers["content-type"].startswith("image/jpeg")
    assert display.headers["cache-control"] == "private, max-age=86400"
    rendered = Image.open(BytesIO(display.content))
    assert rendered.format == "JPEG"
    assert rendered.size == (1600, 800)
    assert _stored_files(tmp_path) == stored


async def test_encode_display_jpeg_runs_in_thread_pool(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from services import photos as photos_service

    caller_id = threading.get_ident()
    worker_ids: list[int] = []
    real = photos_service.build_display_jpeg

    def tracking(body: bytes) -> bytes:
        worker_ids.append(threading.get_ident())
        return real(body)

    monkeypatch.setattr(photos_service, "build_display_jpeg", tracking)
    encoded = await encode_display_jpeg(_image_bytes(size=(32, 24)))
    assert worker_ids != []
    assert worker_ids[0] != caller_id
    assert Image.open(BytesIO(encoded)).format == "JPEG"


async def test_parallel_display_requests(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    ids: list[int] = []
    for index in range(4):
        created = await _post_photo(
            client,
            _image_bytes(size=(2000, 1000)),
            data={"name": f"Parallel {index}"},
        )
        assert created.status_code == 201
        ids.append(created.json()["id"])

    display_calls = [client.get(f"/photos/{photo_id}/display") for photo_id in ids]
    responses = await asyncio.gather(*display_calls)
    assert [response.status_code for response in responses] == [200, 200, 200, 200]
    for response in responses:
        assert response.headers["content-type"].startswith("image/jpeg")
        assert Image.open(BytesIO(response.content)).size == (1600, 800)
    assert len(_stored_files(tmp_path)) == 4


async def test_png_and_webp_uploads(photo_client: AsyncClient, tmp_path: Path) -> None:
    client = photo_client
    png_bytes = _image_bytes(fmt="PNG")
    png = await _post_photo(
        client,
        png_bytes,
        filename="room.png",
        content_type="image/png",
        data={"name": "PNG room"},
    )
    assert png.status_code == 201
    png_body = png.json()
    assert png_body["content_type"] == "image/png"
    png_id = png_body["id"]
    png_key = _photo_key(photo_id=png_id, phase_name=None, original_extension=".png")
    png_path = _storage_path(tmp_path, png_key)
    assert _stored_files(tmp_path) == [png_path]
    assert png_path.read_bytes() == png_bytes

    png_file = await client.get(f"/photos/{png_id}/file")
    assert png_file.status_code == 200
    assert png_file.headers["content-type"].startswith("image/png")
    assert png_file.content == png_bytes

    png_display = await client.get(f"/photos/{png_id}/display")
    assert png_display.status_code == 200
    assert png_display.headers["content-type"].startswith("image/jpeg")
    assert Image.open(BytesIO(png_display.content)).format == "JPEG"
    assert _stored_files(tmp_path) == [png_path]

    webp_bytes = _image_bytes(fmt="WEBP")
    webp = await _post_photo(
        client,
        webp_bytes,
        filename="yard.webp",
        content_type="image/webp",
        data={"name": "WebP yard"},
    )
    assert webp.status_code == 201
    webp_body = webp.json()
    assert webp_body["content_type"] == "image/webp"
    webp_id = webp_body["id"]
    webp_key = _photo_key(photo_id=webp_id, phase_name=None, original_extension=".webp")
    webp_path = _storage_path(tmp_path, webp_key)
    assert _stored_files(tmp_path) == [png_path, webp_path]
    assert webp_path.read_bytes() == webp_bytes

    webp_file = await client.get(f"/photos/{webp_id}/file")
    assert webp_file.status_code == 200
    assert webp_file.headers["content-type"].startswith("image/webp")
    assert webp_file.content == webp_bytes

    webp_display = await client.get(f"/photos/{webp_id}/display")
    assert webp_display.status_code == 200
    assert webp_display.headers["content-type"].startswith("image/jpeg")
    assert Image.open(BytesIO(webp_display.content)).format == "JPEG"
    assert _stored_files(tmp_path) == [png_path, webp_path]


async def test_rejects_text_file_and_oversized_upload(
    photo_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client = photo_client
    rejected = await _post_photo(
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
    too_big = await _post_photo(client, large, data={"name": "Huge"})
    assert too_big.status_code == 413
    get_settings.cache_clear()


async def test_blank_name_returns_422(photo_client: AsyncClient) -> None:
    client = photo_client
    response = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "   "},
    )
    assert response.status_code == 422


async def test_trade_without_phase_returns_409(photo_client: AsyncClient) -> None:
    client = photo_client
    phase = await _create_phase(client, name="Phase A")
    trade = await _create_trade(client, phase["id"], name="Trade A")
    response = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "Detached trade", "trade_id": trade["id"]},
    )
    assert response.status_code == 409


async def test_trade_from_other_phase_returns_409(photo_client: AsyncClient) -> None:
    client = photo_client
    phase_a = await _create_phase(client, name="Phase A")
    phase_b = await _create_phase(client, name="Phase B")
    trade_b = await _create_trade(client, phase_b["id"], name="Trade B")
    response = await _post_photo(
        client,
        _image_bytes(),
        data={
            "name": "Wrong phase",
            "phase_id": phase_a["id"],
            "trade_id": trade_b["id"],
        },
    )
    assert response.status_code == 409


async def test_list_filters(photo_client: AsyncClient) -> None:
    client = photo_client
    phase_a = await _create_phase(client, name="Phase Alpha")
    phase_b = await _create_phase(client, name="Phase Beta")
    trade_a = await _create_trade(client, phase_a["id"], name="Trade One")
    unassigned = await _post_photo(client, _image_bytes(), data={"name": "Loose photo"})
    assert unassigned.status_code == 201
    tagged = await _post_photo(
        client,
        _image_bytes(),
        data={
            "name": "Kitchen sink",
            "description": "Under counter",
            "place": "Kitchen",
            "phase_id": phase_a["id"],
            "trade_id": trade_a["id"],
        },
    )
    assert tagged.status_code == 201
    other = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "Garage door", "place": "Garage", "phase_id": phase_b["id"]},
    )
    assert other.status_code == 201

    by_phase = await client.get("/photos", params={"phase_id": [phase_a["id"]]})
    assert by_phase.status_code == 200
    phase_names = {row["name"] for row in by_phase.json()}
    assert phase_names == {"Kitchen sink"}

    by_trade = await client.get("/photos", params={"trade_id": [trade_a["id"]]})
    assert by_trade.status_code == 200
    assert {row["name"] for row in by_trade.json()} == {"Kitchen sink"}

    by_place = await client.get("/photos", params={"place": "Kitchen"})
    assert by_place.status_code == 200
    assert {row["name"] for row in by_place.json()} == {"Kitchen sink"}

    no_phase = await client.get("/photos", params={"include_unassigned_phase": True})
    assert no_phase.status_code == 200
    assert any(row["name"] == "Loose photo" for row in no_phase.json())

    by_query = await client.get("/photos", params={"query": "garage"})
    assert by_query.status_code == 200
    assert {row["name"] for row in by_query.json()} == {"Garage door"}


async def test_delete_removes_row_files_and_empty_directories(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    phase = await _create_phase(client, name="Site Work")
    created = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "Delete me", "phase_id": phase["id"]},
    )
    assert created.status_code == 201
    photo_id = created.json()["id"]
    sibling = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "Keep me", "phase_id": phase["id"]},
    )
    assert sibling.status_code == 201
    sibling_id = sibling.json()["id"]
    sibling_original = _photo_key(
        photo_id=sibling_id,
        phase_name="Site Work",
        original_extension=".jpg",
    )

    removed = await client.delete(f"/photos/{photo_id}")
    assert removed.status_code == 204
    assert (await client.get(f"/photos/{photo_id}")).status_code == 404
    assert _storage_path(tmp_path, sibling_original).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, sibling_original)]
    empty_dirs = [path for path in tmp_path.rglob("*") if path.is_dir() and not any(path.iterdir())]
    assert empty_dirs == []

    removed_sibling = await client.delete(f"/photos/{sibling_id}")
    assert removed_sibling.status_code == 204
    assert list(tmp_path.rglob("*")) == []


async def test_place_path_traversal_stays_in_media_root(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    created = await _post_photo(
        client,
        _image_bytes(),
        data={"name": "Safe place", "place": "../../secret"},
    )
    assert created.status_code == 201

    resolved_root = tmp_path.resolve()
    for path in tmp_path.rglob("*"):
        assert path.resolve().is_relative_to(resolved_root)
    secret = tmp_path.parent / "secret"
    assert not secret.exists()


def _storage_path(root: Path, key: str) -> Path:
    return root.joinpath(*PurePosixPath(key).parts)


def _stored_files(root: Path) -> list[Path]:
    return sorted(path for path in root.rglob("*") if path.is_file())


async def test_patch_moves_files_when_phase_and_place_change(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    phase = await _create_phase(client, name="Site Work")
    created = await _post_photo(client, _image_bytes(), data={"name": "Move me"})
    assert created.status_code == 201
    photo_id = created.json()["id"]
    original_key = _photo_key(
        photo_id=photo_id,
        phase_name=None,
        original_extension=".jpg",
    )
    assert _storage_path(tmp_path, original_key).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, original_key)]

    patched = await client.patch(
        f"/photos/{photo_id}",
        json={
            "name": "Move me",
            "description": None,
            "place": "Living Room",
            "phase_id": phase["id"],
            "trade_id": None,
        },
    )
    assert patched.status_code == 200
    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 200
    assert display.headers["content-type"].startswith("image/jpeg")

    new_original_key = _photo_key(
        photo_id=photo_id,
        phase_name="Site Work",
        original_extension=".jpg",
    )
    assert new_original_key == f"photos/{storage_slug('Site Work')}/{photo_id}-original.jpg"
    assert not _storage_path(tmp_path, original_key).exists()
    assert not _storage_path(tmp_path, original_key).parent.exists()
    assert _storage_path(tmp_path, new_original_key).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, new_original_key)]

    reset = await client.patch(
        f"/photos/{photo_id}",
        json={
            "name": "Move me",
            "description": None,
            "place": None,
            "phase_id": None,
            "trade_id": None,
        },
    )
    assert reset.status_code == 200
    unassigned_original = _photo_key(
        photo_id=photo_id,
        phase_name=None,
        original_extension=".jpg",
    )
    assert unassigned_original == f"photos/~unassigned/{photo_id}-original.jpg"
    assert not _storage_path(tmp_path, new_original_key).exists()
    assert not _storage_path(tmp_path, new_original_key).parent.exists()
    assert _storage_path(tmp_path, unassigned_original).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, unassigned_original)]


async def test_phase_rename_relocates_photo_files(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    phase = await _create_phase(client, name="Rough In")
    trade = await _create_trade(client, phase["id"], name="Electric")
    created = await _post_photo(
        client,
        _image_bytes(),
        data={
            "name": "Panel rough",
            "place": "Garage",
            "phase_id": phase["id"],
            "trade_id": trade["id"],
        },
    )
    assert created.status_code == 201
    photo_id = created.json()["id"]
    old_original = _photo_key(
        photo_id=photo_id,
        phase_name="Rough In",
        original_extension=".jpg",
    )
    assert _storage_path(tmp_path, old_original).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, old_original)]

    renamed = await client.patch(
        f"/schedule/phases/{phase['id']}",
        json={"name": "Finishing"},
    )
    assert renamed.status_code == 200

    new_original = _photo_key(
        photo_id=photo_id,
        phase_name="Finishing",
        original_extension=".jpg",
    )
    assert new_original == f"photos/{storage_slug('Finishing')}/{photo_id}-original.jpg"
    assert not _storage_path(tmp_path, old_original).exists()
    assert not _storage_path(tmp_path, old_original).parent.exists()
    assert _storage_path(tmp_path, new_original).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, new_original)]

    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 200
    assert display.headers["content-type"].startswith("image/jpeg")

    deleted_phase = await client.delete(f"/schedule/phases/{phase['id']}")
    assert deleted_phase.status_code == 204

    detail = await client.get(f"/photos/{photo_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["phase_id"] is None
    assert body["trade_id"] is None
    assert body["phase_name"] is None
    assert body["trade_name"] is None

    detached_original = _photo_key(
        photo_id=photo_id,
        phase_name=None,
        original_extension=".jpg",
    )
    assert detached_original == f"photos/~unassigned/{photo_id}-original.jpg"
    assert not _storage_path(tmp_path, new_original).exists()
    assert not _storage_path(tmp_path, new_original).parent.exists()
    assert _storage_path(tmp_path, detached_original).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, detached_original)]


async def test_trade_delete_clears_link_but_keeps_storage_key(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    phase = await _create_phase(client, name="Structure")
    trade = await _create_trade(client, phase["id"], name="Framing")
    created = await _post_photo(
        client,
        _image_bytes(),
        data={
            "name": "Beam shot",
            "place": "Attic",
            "phase_id": phase["id"],
            "trade_id": trade["id"],
        },
    )
    assert created.status_code == 201
    photo_id = created.json()["id"]
    original_key = _photo_key(
        photo_id=photo_id,
        phase_name="Structure",
        original_extension=".jpg",
    )
    assert _storage_path(tmp_path, original_key).is_file()

    removed_trade = await client.delete(f"/schedule/trades/{trade['id']}")
    assert removed_trade.status_code == 204

    detail = await client.get(f"/photos/{photo_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["phase_id"] == phase["id"]
    assert body["trade_id"] is None
    assert body["trade_name"] is None

    assert _storage_path(tmp_path, original_key).is_file()
    assert _stored_files(tmp_path) == [_storage_path(tmp_path, original_key)]


async def test_native_size_under_max_edge_is_kept_on_display(
    photo_client: AsyncClient,
) -> None:
    client = photo_client
    original = _image_bytes(fmt="JPEG", size=(800, 400))
    created = await _post_photo(client, original, data={"name": "Small facade"})
    assert created.status_code == 201
    body = created.json()
    assert body["display_width"] == 800
    assert body["display_height"] == 400

    display = await client.get(f"/photos/{body['id']}/display")
    assert display.status_code == 200
    rendered = Image.open(BytesIO(display.content))
    assert rendered.format == "JPEG"
    assert rendered.size == (800, 400)


async def test_missing_photo_display_and_file_return_404(photo_client: AsyncClient) -> None:
    client = photo_client
    missing_id = 999_999
    display = await client.get(f"/photos/{missing_id}/display")
    assert display.status_code == 404
    file_response = await client.get(f"/photos/{missing_id}/file")
    assert file_response.status_code == 404


async def test_missing_original_file_display_and_file_return_507(
    photo_client: AsyncClient,
    tmp_path: Path,
) -> None:
    client = photo_client
    created = await _post_photo(client, _image_bytes(), data={"name": "Lost file"})
    assert created.status_code == 201
    photo_id = created.json()["id"]
    original_key = _photo_key(
        photo_id=photo_id,
        phase_name=None,
        original_extension=".jpg",
    )
    original_path = _storage_path(tmp_path, original_key)
    assert original_path.is_file()
    original_path.unlink()

    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 507
    file_response = await client.get(f"/photos/{photo_id}/file")
    assert file_response.status_code == 507


async def test_display_applies_exif_orientation_transpose(photo_client: AsyncClient) -> None:
    client = photo_client
    original = _jpeg_with_exif_orientation(size=(100, 200), orientation=6)
    created = await _post_photo(client, original, data={"name": "Portrait rotated"})
    assert created.status_code == 201
    body = created.json()
    photo_id = body["id"]
    assert body["display_width"] == 200
    assert body["display_height"] == 100

    file_response = await client.get(f"/photos/{photo_id}/file")
    assert file_response.status_code == 200
    assert file_response.content == original
    stored = Image.open(BytesIO(file_response.content))
    assert stored.size == (100, 200)
    assert stored.getexif().get(0x0112) == 6

    display = await client.get(f"/photos/{photo_id}/display")
    assert display.status_code == 200
    rendered = Image.open(BytesIO(display.content))
    assert rendered.format == "JPEG"
    assert rendered.size == (200, 100)
