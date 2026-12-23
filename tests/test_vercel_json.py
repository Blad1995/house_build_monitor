from __future__ import annotations

import json
from pathlib import Path


def test_vercel_services_declare_frameworks() -> None:
    """Each service must set framework so Vercel does not auto-detect conflicting presets."""
    config_path = Path(__file__).resolve().parents[1] / "vercel.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    services = config["services"]
    assert services["web"]["framework"] == "nextjs"
    assert services["api"]["framework"] == "fastapi"