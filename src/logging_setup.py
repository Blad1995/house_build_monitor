from __future__ import annotations

import logging
import sys

from loguru import logger

from settings import Environment, LogLevel, Settings

_HUMAN_FORMAT = "{time:YYYY-MM-DD HH:mm:ss.SSS} | {level:<8} | {name}:{function}:{line} - {message}"

_INTERCEPT_LOGGER_NAMES = (
    "uvicorn",
    "uvicorn.error",
    "uvicorn.access",
    "fastapi",
    "sqlalchemy.engine",
)


class InterceptHandler(logging.Handler):
    """Send stdlib logging records to Loguru."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            level: str | int = logger.level(record.levelname).name
        except ValueError:
            level = record.levelno

        frame = logging.currentframe()
        depth = 2
        while frame is not None and frame.f_code.co_filename == logging.__file__:
            frame = frame.f_back
            depth += 1

        logger.opt(depth=depth, exception=record.exc_info).log(level, record.getMessage())


def configure_logging(settings: Settings) -> None:
    """Configure process-wide Loguru sinks and stdlib log interception.

    Parameters
    ----------
    settings
        Logging and environment options for this process.
    """
    level = settings.log_level
    debug_level = settings.log_level in {LogLevel.TRACE, LogLevel.DEBUG}

    logger.remove()

    if settings.environment is Environment.LOCAL:
        logger.add(
            sys.stderr,
            level=level,
            format=_HUMAN_FORMAT,
            colorize=True,
            diagnose=debug_level,
            backtrace=debug_level,
        )
    else:
        logger.add(
            sys.stderr,
            level=level,
            serialize=True,
            diagnose=debug_level,
            backtrace=debug_level,
        )

    logging.basicConfig(handlers=[InterceptHandler()], level=0, force=True)

    for name in _INTERCEPT_LOGGER_NAMES:
        logging_logger = logging.getLogger(name)
        logging_logger.handlers = []
        logging_logger.propagate = True
