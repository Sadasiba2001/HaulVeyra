import math
import time
from collections.abc import Iterator

import httpx
from django.test import SimpleTestCase

from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceTimeoutError, ExternalServiceUnavailableError
from src.common.execution_budget import execution_budget, get_remaining_seconds

URL = 'https://api.example.com/resource'


class ExecutionBudgetTests(SimpleTestCase):
    def setUp(self) -> None:
        self.requests: list[httpx.Request] = []
        self.delays: list[float] = []
        self.status_code = 200

    def create_client(self) -> HttpClient:
        def handle(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            return httpx.Response(self.status_code, json={})

        client = httpx.Client(transport=httpx.MockTransport(handle), timeout=10)
        self.addCleanup(client.close)
        return HttpClient(client, 'example', sleep=self.delays.append)

    def test_has_no_limit_by_default(self) -> None:
        self.assertEqual(get_remaining_seconds(), math.inf)

        self.create_client().get_json(URL)

        self.assertEqual(self.requests[0].extensions['timeout']['read'], 10)

    def test_nested_budget_cannot_extend_the_outer_budget(self) -> None:
        with execution_budget(5):
            with execution_budget(50):
                self.assertLessEqual(get_remaining_seconds(), 5)
        self.assertEqual(get_remaining_seconds(), math.inf)

    def test_shortens_request_timeout(self) -> None:
        with execution_budget(3):
            self.create_client().get_json(URL)

        self.assertLessEqual(self.requests[0].extensions['timeout']['read'], 3)

    def test_stops_reading_a_slow_response_at_the_deadline(self) -> None:
        chunks_sent: list[int] = []

        def stream_slowly() -> Iterator[bytes]:
            for number in range(100):
                chunks_sent.append(number)
                time.sleep(0.01)
                yield b' '

        client = httpx.Client(
            transport=httpx.MockTransport(
                lambda request: httpx.Response(200, content=stream_slowly())
            )
        )
        self.addCleanup(client.close)

        with execution_budget(0.05), self.assertRaises(ExternalServiceTimeoutError):
            HttpClient(client, 'example').get_json(URL)

        self.assertLess(len(chunks_sent), 20)

    def test_does_not_send_requests_after_the_deadline(self) -> None:
        with execution_budget(0), self.assertRaises(ExternalServiceTimeoutError):
            self.create_client().get_json(URL)

        self.assertEqual(self.requests, [])

    def test_does_not_retry_beyond_the_deadline(self) -> None:
        self.status_code = 503

        with execution_budget(0.1), self.assertRaises(ExternalServiceUnavailableError):
            self.create_client().get_json(URL)

        self.assertEqual(len(self.requests), 1)
        self.assertEqual(self.delays, [])
