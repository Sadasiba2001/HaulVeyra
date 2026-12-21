import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager

logger = logging.getLogger(__name__)


@contextmanager
def log_stage_duration(stage: str) -> Iterator[None]:
    started_at = time.perf_counter()
    try:
        yield
    finally:
        logger.info(
            'Stage finished stage=%s duration_ms=%.1f',
            stage,
            (time.perf_counter() - started_at) * 1000,
        )
