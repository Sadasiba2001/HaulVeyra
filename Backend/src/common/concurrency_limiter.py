import threading
from collections.abc import Iterator
from contextlib import contextmanager

from src.common.exceptions import TooManyConcurrentRequestsError


class ConcurrencyLimiter:
    def __init__(self, max_concurrent_requests: int) -> None:
        self._slots = threading.BoundedSemaphore(max_concurrent_requests)

    @contextmanager
    def acquire_slot(self) -> Iterator[None]:
        if not self._slots.acquire(blocking=False):
            raise TooManyConcurrentRequestsError()
        try:
            yield
        finally:
            self._slots.release()
