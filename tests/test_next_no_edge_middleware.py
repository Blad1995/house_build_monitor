from __future__ import annotations

import json
import subprocess
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[1]
_FRONTEND = _REPO_ROOT / "frontend"


def test_frontend_has_no_edge_middleware_file() -> None:
    assert not (_FRONTEND / "src/middleware.ts").exists()


def test_next_build_does_not_emit_edge_middleware() -> None:
    env = {**subprocess.os.environ, "NEXT_TELEMETRY_DISABLED": "1"}
    subprocess.run(
        ["bun", "run", "build"],
        cwd=_FRONTEND,
        env=env,
        check=True,
        capture_output=True,
        text=True,
    )
    manifest_path = _FRONTEND / ".next/server/middleware-manifest.json"
    assert manifest_path.is_file()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    middleware = manifest.get("middleware", {})
    assert middleware == {}, f"expected no middleware entries, got {middleware!r}"
    assert manifest.get("sortedMiddleware", []) == []