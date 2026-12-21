import threading
import time
from collections.abc import Callable

from src.common.exceptions import ExternalServiceUnavailableError


class RateLimiter:
    def __init__(
        self,
        requests_per_second: float,
        max_wait_seconds: float,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._interval_seconds = 1 / requests_per_second
        self._max_wait_seconds = max_wait_seconds
        self._clock = clock
        self._sleep = sleep
        self._next_request_at = 0.0
        self._lock = threading.Lock()

    def acquire(self) -> None:
        with self._lock:
            now = self._clock()
            request_at = max(now, self._next_request_at)
            wait_seconds = request_at - now
            if wait_seconds > self._max_wait_seconds:
                raise ExternalServiceUnavailableError()
            self._next_request_at = request_at + self._interval_seconds
        if wait_seconds > 0:
            self._sleep(wait_seconds)
