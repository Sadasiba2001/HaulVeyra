from django.test import SimpleTestCase

from src.common.clients import Quota, QuotaLimiter


class QuotaLimiterTests(SimpleTestCase):
    def setUp(self) -> None:
        self.now = 0.0

    def sleep(self, seconds: float) -> None:
        self.now += seconds

    def create_limiter(self, *quotas: Quota) -> QuotaLimiter:
        return QuotaLimiter(quotas, clock=lambda: self.now, sleep=self.sleep)

    def test_grants_only_remaining_units(self) -> None:
        limiter = self.create_limiter(Quota(600, 60))

        self.assertEqual(limiter.acquire_up_to(500, 0), 500)
        self.assertEqual(limiter.acquire_up_to(500, 0), 100)
        self.assertEqual(limiter.acquire_up_to(500, 0), 0)

    def test_waits_until_units_are_released(self) -> None:
        limiter = self.create_limiter(Quota(600, 60))
        limiter.acquire_up_to(600, 0)

        self.assertEqual(limiter.acquire_up_to(100, 59), 0)
        self.assertEqual(self.now, 0)
        self.assertEqual(limiter.acquire_up_to(100, 60), 100)
        self.assertEqual(self.now, 60)

    def test_respects_every_quota(self) -> None:
        limiter = self.create_limiter(Quota(600, 60), Quota(1000, 3600))
        limiter.acquire_up_to(600, 0)
        self.now = 61

        self.assertEqual(limiter.acquire_up_to(600, 0), 400)
        self.now = 122
        self.assertEqual(limiter.acquire_up_to(600, 100), 0)
        self.now = 3600
        self.assertEqual(limiter.acquire_up_to(600, 0), 600)
