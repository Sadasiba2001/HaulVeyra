from django.test import SimpleTestCase

from src.common.concurrency_limiter import ConcurrencyLimiter
from src.common.exceptions import TooManyConcurrentRequestsError
from src.common.exceptions.exception_handler import api_exception_handler


class ConcurrencyLimiterTests(SimpleTestCase):
    def test_rejects_requests_above_the_limit(self) -> None:
        limiter = ConcurrencyLimiter(2)

        with limiter.acquire_slot(), limiter.acquire_slot():
            with self.assertRaises(TooManyConcurrentRequestsError):
                with limiter.acquire_slot():
                    self.fail('The slot must not be granted')

    def test_releases_slot_after_failure(self) -> None:
        limiter = ConcurrencyLimiter(1)

        for _ in range(3):
            with self.assertRaises(ValueError), limiter.acquire_slot():
                raise ValueError

    def test_error_response_includes_retry_after(self) -> None:
        response = api_exception_handler(TooManyConcurrentRequestsError(), {})

        self.assertEqual(response.status_code, 429)
        self.assertEqual(response['Retry-After'], '5')
        self.assertEqual(response.data['errors'], {'code': 'too_many_concurrent_requests'})
