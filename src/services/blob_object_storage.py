from __future__ import annotations

from pathlib import PurePosixPath

from vercel.blob import errors as blob_errors
from vercel.blob.sync import copy_blob, delete_blob, get_blob, put_blob

from services.object_storage import _validate_object_key

_ACCESS = "private"


class VercelBlobObjectStorage:
    """Store objects in a private Vercel Blob store using logical pathnames."""

    def put(self, key: str, body: bytes, *, content_type: str | None = None) -> None:
        _validate_object_key(key)
        try:
            put_blob(
                key,
                body,
                access=_ACCESS,
                content_type=content_type,
                allow_overwrite=True,
            )
        except blob_errors.BlobError as exc:
            raise OSError(str(exc)) from exc

    def read(self, key: str) -> bytes:
        _validate_object_key(key)
        try:
            return get_blob(key, access=_ACCESS).body
        except blob_errors.BlobNotFoundError as exc:
            raise FileNotFoundError(key) from exc
        except blob_errors.BlobError as exc:
            raise OSError(str(exc)) from exc

    def delete(self, key: str) -> None:
        _validate_object_key(key)
        try:
            delete_blob(key)
        except blob_errors.BlobNotFoundError:
            return
        except blob_errors.BlobError as exc:
            raise OSError(str(exc)) from exc

    def move(self, source_key: str, dest_key: str) -> None:
        _validate_object_key(source_key)
        _validate_object_key(dest_key)
        try:
            copy_blob(
                source_key,
                dest_key,
                access=_ACCESS,
                allow_overwrite=True,
            )
            delete_blob(source_key)
        except blob_errors.BlobNotFoundError as exc:
            raise FileNotFoundError(source_key) from exc
        except blob_errors.BlobError as exc:
            raise OSError(str(exc)) from exc