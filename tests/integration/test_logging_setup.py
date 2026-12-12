from __future__ import annotations

import json
from collections.abc import Iterator
from contextlib import contextmanager

import pytest
from loguru import logger

from logging_setup import configure_logging
from settings import Environment, LogLevel, Settings


@contextmanager
def capture_logs(level: str = "INFO", fmt: str = "{message}") -> Iterator[list[str]]:
    """Capture Loguru output in a list for assertions."""
    output: list[str] = []
    handler_id = logger.add(output.append, level=level, format=fmt)
    try:
        yield output
    finally:
        logger.remove(handler_id)


def test_configure_logging_emits_captured_message() -> None:
    configure_logging(Settings(log_level=LogLevel.INFO))
    with capture_logs() as output:
        logger.info("logging smoke")
    assert any("logging smoke" in line for line in output)


def test_configure_logging_reapplies_level(capfd: pytest.CaptureFixture[str]) -> None:
    configure_logging(Settings(log_level=LogLevel.WARNING, environment=Environment.LOCAL))
    configure_logging(Settings(log_level=LogLevel.ERROR, environment=Environment.LOCAL))
    logger.warning("hidden")
    logger.error("visible")
    err = capfd.readouterr().err
    assert "hidden" not in err
    assert "visible" in err


def test_configure_logging_json_stderr_for_non_local(
    capfd: pytest.CaptureFixture[str],
) -> None:
    configure_logging(
        Settings(
            log_level=LogLevel.INFO,
            environment=Environment.PRODUCTION,
            session_secret="test-session-secret",
        )
    )
    logger.bind(request_id="abc").info("structured")
    err = capfd.readouterr().err.strip()
    record = json.loads(err)
    assert record["record"]["message"] == "structured"
    assert record["record"]["extra"]["request_id"] == "abc"
