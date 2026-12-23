from __future__ import annotations

import shutil
from pathlib import Path, PurePosixPath
from typing import Protocol


def _validate_object_key(key: str) -> None:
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
        self._discard_empty_parents(path)

    def move(self, source_key: str, dest_key: str) -> None:
        source = self._path_for_key(source_key)
        dest = self._path_for_key(dest_key)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(source, dest)
        self._discard_empty_parents(source)

    def prune_empty_directories(self) -> None:
        """Remove every empty directory under the media root."""
        root = self._root.resolve()
        if not root.is_dir():
            return
        directories = [path for path in root.rglob("*") if path.is_dir() and not path.is_symlink()]
        for directory in sorted(directories, key=lambda path: len(path.parts), reverse=True):
            self._remove_directory_if_empty(directory)

    def _path_for_key(self, key: str) -> Path:
        _validate_object_key(key)
        posix = PurePosixPath(key)
        path = self._root.joinpath(*posix.parts)
        resolved = path.resolve()
        root_resolved = self._root.resolve()
        if not resolved.is_relative_to(root_resolved):
            msg = "storage key escapes the media root"
            raise ValueError(msg)
        return path

    def _discard_empty_parents(self, path: Path) -> None:
        """Remove empty directories left above a deleted or moved file."""
        root = self._root.resolve()
        current = path.parent.resolve()
        while current != root and current.is_relative_to(root):
            if current.is_symlink() or not self._remove_directory_if_empty(current):
                return
            current = current.parent

    @staticmethod
    def _remove_directory_if_empty(directory: Path) -> bool:
        try:
            directory.rmdir()
        except OSError:
            return False
        return True
