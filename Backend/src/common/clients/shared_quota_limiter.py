import time
from collections.abc import Callable, Sequence

from django.core.cache.backends.base import BaseCache

from src.common.clients.quota_limiter import Quota


class SharedQuotaLimiter:
    def __init__(
        self,
        name: str,
        quotas: Sequence[Quota],
        cache: BaseCache,
        clock: Callable[[], float] = time.time,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._name = name
        self._quotas = quotas
        self._cache = cache
        self._clock = clock
        self._sleep = sleep

    def acquire_up_to(self, units: int, max_wait_seconds: float) -> int:
        deadline = self._clock() + max_wait_seconds
        while True:
            now = self._clock()
            granted_units, wait_seconds = self._reserve(units, now)
            if granted_units > 0:
                return granted_units
            if now + wait_seconds > deadline:
                return 0
            self._sleep(wait_seconds)

    def _reserve(self, units: int, now: float) -> tuple[int, float]:
        granted_units = units
        wait_seconds = 0.0
        for quota in self._quotas:
            key = self._build_key(quota, now)
            self._cache.add(key, 0, 2 * quota.period_seconds)
            previously_used = self._cache.incr(key, units) - units
            available_units = max(0, quota.limit - previously_used)
            granted_units = min(granted_units, available_units)
            if available_units == 0:
                wait_seconds = max(wait_seconds, quota.period_seconds - now % quota.period_seconds)
        if granted_units < units:
            for quota in self._quotas:
                self._cache.decr(self._build_key(quota, now), units - granted_units)
        return granted_units, wait_seconds

    def _build_key(self, quota: Quota, now: float) -> str:
        window = int(now // quota.period_seconds)
        return f'quota:{self._name}:{quota.period_seconds}:{window}'
