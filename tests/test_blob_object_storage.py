from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from services.blob_object_storage import VercelBlobObjectStorage
from vercel.blob import errors as blob_errors


def test_put_read_move_and_delete_use_blob_sync() -> None:
    storage = VercelBlobObjectStorage()
    with (
        patch("services.blob_object_storage.put_blob") as put_blob,
        patch("services.blob_object_storage.get_blob") as get_blob,
        patch("services.blob_object_storage.copy_blob") as copy_blob,
        patch("services.blob_object_storage.delete_blob") as delete_blob,
    ):
        get_blob.return_value = MagicMock(body=b"display")
        storage.put("photos/incoming/a-display.jpg", b"jpeg")
        put_blob.assert_called_once()
        assert storage.read("photos/1-display.jpg") == b"display"
        storage.move("photos/incoming/a-original.jpg", "photos/phase/1-original.jpg")
        copy_blob.assert_called_once()
        delete_blob.assert_called()
        storage.delete("photos/phase/1-original.jpg")
        assert delete_blob.call_count >= 2


def test_read_maps_blob_not_found_to_file_not_found() -> None:
    storage = VercelBlobObjectStorage()
    with patch("services.blob_object_storage.get_blob") as get_blob:
        get_blob.side_effect = blob_errors.BlobNotFoundError("missing")
        with pytest.raises(FileNotFoundError):
            storage.read("photos/missing.jpg")