#!/usr/bin/env python3
"""Prove Vercel /api rewrite + request.path transform reaches FastAPI routes.

Runs a local ASGI stack that applies the same path rewrite as vercel.json
(public /api/:path* -> runtime /:path*) and exercises the real FastAPI app.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from starlette.testclient import TestClient

_REPO_ROOT = Path(__file__).resolve().parents[1]
if str(_REPO_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT / "src"))


def _load_api_rewrite_transform() -> tuple[str, str]:
    config = json.loads((_REPO_ROOT / "vercel.json").read_text(encoding="utf-8"))
    api_rewrite = next(
        rewrite
        for rewrite in config["rewrites"]
        if isinstance(rewrite.get("destination"), dict)
        and rewrite["destination"].get("service") == "api"
    )
    source = api_rewrite["source"]
    args = api_rewrite["transforms"][0]["args"]
    return source, args


def _runtime_path(public_path: str, source: str, args: str) -> str:
    """Mirror Vercel path-to-regexp capture for our /api/:path* -> /:path* config."""
    if source != "/api/:path*" or args != "/:path*":
        msg = f"unsupported vercel.json pattern: {source!r} -> {args!r}"
        raise ValueError(msg)
    match = re.fullmatch(r"/api(?:/(?P<path>.+))?", public_path)
    if match is None:
        msg = f"path {public_path!r} does not match {source}"
        raise ValueError(msg)
    captured = match.group("path")
    if captured is None:
        return "/"
    return f"/{captured}"


class VercelApiPathTransformMiddleware:
    """Apply vercel.json request.path transform before the FastAPI app."""

    def __init__(self, app: object, *, source: str, args: str) -> None:
        self.app = app
        self._source = source
        self._args = args

    async def __call__(self, scope: dict, receive: object, send: object) -> None:
        if scope["type"] == "http":
            path = scope["path"]
            try:
                runtime_path = _runtime_path(path, self._source, self._args)
            except ValueError:
                runtime_path = path
            if runtime_path != path:
                scope = {**scope, "path": runtime_path}
        await self.app(scope, receive, send)


def main() -> int:
    from api.app import app

    source, args = _load_api_rewrite_transform()
    wrapped = VercelApiPathTransformMiddleware(app, source=source, args=args)
    client = TestClient(wrapped, raise_server_exceptions=False)

    cases = [
        ("/api/health", {"status": "ok"}),
        ("/api/invoices", None),
    ]

    print(f"vercel rewrite: source={source!r} request.path args={args!r}")
    for public_path, expected_json in cases:
        runtime = _runtime_path(public_path, source, args)
        response = client.get(public_path)
        print(
            f"GET {public_path} -> runtime {runtime!r}: "
            f"HTTP {response.status_code} body={response.text[:200]}"
        )
        if response.status_code == 404 and response.json() == {"detail": "Not Found"}:
            print("route still unmatched (prefix not stripped)")
            return 1
        if expected_json is not None:
            if response.status_code != 200 or response.json() != expected_json:
                return 1

    print("ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())