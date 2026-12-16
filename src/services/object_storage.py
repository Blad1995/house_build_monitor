from __future__ import annotations

import shutil
from pathlib import Path, PurePosixPath
from typing import Protocol


class ObjectStorage(Protocol):
    def put(self, key: str, body: bytes) -> None: ...

    def read(self, key: str) -> bytes: ...

    def delete(self, key: str) -> None: ...

    def move(self, source_key: str, dest_key: str) -> None: ...


class LocalFilesystemStorage:
    """Store objects as files under a single directory on the local filesystem."""

    def __init__(self, *, root: Path) -> None:
        self._root = root

    def put(self, key: str, body: bytes) -> None:
        path = self._path_for_key(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)

    def read(self, key: str) -> bytes:
        return self._path_for_key(key).read_bytes()

    def delete(self, key: str) -> None:
        path = self._path_for_key(key)
        if path.is_file():
            path.unlink()

    def move(self, source_key: str, dest_key: str) -> None:
        source = self._path_for_key(source_key)
        dest = self._path_for_key(dest_key)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(source, dest)

    def _path_for_key(self, key: str) -> Path:
        if not key:
            msg = "storage key must not be empty"
            raise ValueError(msg)
        posix = PurePosixPath(key)
        if posix.is_absolute():
            msg = "storage key must be relative"
            raise ValueError(msg)
        if ".." in posix.parts:
            msg = "storage key must not contain .."
            raise ValueError(msg)
        path = self._root.joinpath(*posix.parts)
        resolved = path.resolve()
        root_resolved = self._root.resolve()
        if not resolved.is_relative_to(root_resolved):
            msg = "storage key escapes the media root"
            raise ValueError(msg)
        return path
