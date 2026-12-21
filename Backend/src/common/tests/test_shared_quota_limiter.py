from concurrent.futures import ThreadPoolExecutor

from django.core.cache.backends.locmem import LocMemCache
from django.test import SimpleTestCase

from src.common.clients import Quota, SharedQuotaLimiter

QUOTAS = (Quota(600, 60), Quota(1000, 3600))


class SharedQuotaLimiterTests(SimpleTestCase):
    def setUp(self) -> None:
        self.now = 0.0
        self.cache = LocMemCache(self.id(), {})
        self.addCleanup(self.cache.clear)

    def sleep(self, seconds: float) -> None:
        self.now += seconds

    def create_limiter(self, *quotas: Quota) -> SharedQuotaLimiter:
        return SharedQuotaLimiter(
            'example', quotas or QUOTAS, self.cache, clock=lambda: self.now, sleep=self.sleep
        )

    def test_shares_usage_between_limiters(self) -> None:
        self.assertEqual(self.create_limiter().acquire_up_to(500, 0), 500)
        self.assertEqual(self.create_limiter().acquire_up_to(500, 0), 100)
        self.assertEqual(self.create_limiter().acquire_up_to(500, 0), 0)

    def test_returns_unused_units_to_every_quota(self) -> None:
        limiter = self.create_limiter()
        limiter.acquire_up_to(700, 0)
        self.now = 60

        self.assertEqual(limiter.acquire_up_to(600, 0), 400)

    def test_waits_for_the_next_window(self) -> None:
        limiter = self.create_limiter(Quota(600, 60))
        self.now = 15
        limiter.acquire_up_to(600, 0)

        self.assertEqual(limiter.acquire_up_to(10, 44), 0)
        self.assertEqual(limiter.acquire_up_to(10, 45), 10)
        self.assertEqual(self.now, 60)

    def test_never_exceeds_the_limit_under_concurrency(self) -> None:
        limiter = self.create_limiter(Quota(100, 60))

        with ThreadPoolExecutor(8) as executor:
            granted = sum(executor.map(lambda _: limiter.acquire_up_to(7, 0), range(40)))

        self.assertLessEqual(granted, 100)
