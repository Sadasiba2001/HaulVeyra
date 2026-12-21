import threading
import time
from collections import deque
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class Quota:
    limit: int
    period_seconds: float


class UnitLimiter(Protocol):
    def acquire_up_to(self, units: int, max_wait_seconds: float) -> int: ...


class QuotaLimiter:
    def __init__(
        self,
        quotas: Sequence[Quota],
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._quotas = quotas
        self._clock = clock
        self._sleep = sleep
        self._usage: deque[tuple[float, int]] = deque()
        self._lock = threading.Lock()

    def acquire_up_to(self, units: int, max_wait_seconds: float) -> int:
        deadline = self._clock() + max_wait_seconds
        while True:
            with self._lock:
                now = self._clock()
                self._discard_expired_usage(now)
                available_units = min(
                    self._get_available_units(quota, now) for quota in self._quotas
                )
                if available_units > 0:
                    granted_units = min(units, available_units)
                    self._usage.append((now, granted_units))
                    return granted_units
                wait_seconds = max(self._get_wait_seconds(quota, now) for quota in self._quotas)
            if now + wait_seconds > deadline:
                return 0
            self._sleep(wait_seconds)

    def _discard_expired_usage(self, now: float) -> None:
        longest_period = max(quota.period_seconds for quota in self._quotas)
        while self._usage and self._usage[0][0] + longest_period <= now:
            self._usage.popleft()

    def _get_available_units(self, quota: Quota, now: float) -> int:
        return quota.limit - sum(
            units for used_at, units in self._usage if used_at + quota.period_seconds > now
        )

    def _get_wait_seconds(self, quota: Quota, now: float) -> float:
        if self._get_available_units(quota, now) > 0:
            return 0
        return min(
            used_at + quota.period_seconds - now
            for used_at, _ in self._usage
            if used_at + quota.period_seconds > now
        )
