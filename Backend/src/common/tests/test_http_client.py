import json
import traceback
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime
from typing import Any

import httpx
from django.test import SimpleTestCase

from src.common.clients import (
    HttpClient,
    RateLimiter,
    RetryPolicy,
    UpstreamRequestRejectedError,
    call_with_fallback,
    get_shared_client,
)
from src.common.exceptions import (
    ExternalServiceError,
    ExternalServiceRateLimitedError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
)

CLIENT_LOGGER = 'src.common.clients.http_client'
URL = 'https://api.example.com/resource'
SECRET = 'hidden-value'

Reply = httpx.Response | type[httpx.RequestError]


class HttpClientTests(SimpleTestCase):
    def setUp(self) -> None:
        self.requests: list[httpx.Request] = []
        self.delays: list[float] = []

    def create_client(self, *replies: Reply, **options: Any) -> HttpClient:
        remaining_replies = iter(replies)

        def handle(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            reply = next(remaining_replies)
            if isinstance(reply, httpx.Response):
                return reply
            raise reply(f'Failed for {request.url}', request=request)

        transport_client = httpx.Client(transport=httpx.MockTransport(handle))
        self.addCleanup(transport_client.close)
        return HttpClient(transport_client, 'example', sleep=self.delays.append, **options)

    def call_and_capture(self, call: Callable[[], Any]) -> tuple[ExternalServiceError, str]:
        with self.assertLogs(CLIENT_LOGGER, 'INFO') as logs:
            with self.assertRaises(ExternalServiceError) as context:
                call()
        return context.exception, '\n'.join(logs.output)

    def test_sends_get_request(self) -> None:
        client = self.create_client(httpx.Response(200, json={'id': 1}))

        with self.assertLogs(CLIENT_LOGGER, 'INFO') as logs:
            result = client.get_json(URL, params={'key': SECRET}, headers={'X-Test': 'yes'})

        self.assertEqual(result, {'id': 1})
        self.assertEqual(self.requests[0].method, 'GET')
        self.assertEqual(self.requests[0].url.params['key'], SECRET)
        self.assertEqual(self.requests[0].headers['X-Test'], 'yes')
        self.assertEqual(len(logs.output), 1)
        self.assertRegex(logs.output[0], r'service=example method=GET status=200 attempt=1')
        self.assertNotIn(SECRET, logs.output[0])
        self.assertNotIn(URL, logs.output[0])

    def test_distinguishes_rate_limits_from_other_failures(self) -> None:
        policy = RetryPolicy(max_attempts=1)

        with self.assertRaises(ExternalServiceRateLimitedError):
            self.create_client(httpx.Response(429), retry_policy=policy).get_json(URL)
        with self.assertRaises(ExternalServiceUnavailableError) as context:
            self.create_client(httpx.Response(503), retry_policy=policy).get_json(URL)
        self.assertNotIsInstance(context.exception, ExternalServiceRateLimitedError)

    def test_sends_post_request_with_form_body(self) -> None:
        client = self.create_client(httpx.Response(200, json=[]))

        self.assertEqual(client.post_form(URL, form={'a': '1,2', 'b': 3}), [])
        self.assertEqual(self.requests[0].method, 'POST')
        self.assertEqual(self.requests[0].content, b'a=1%2C2&b=3')

    def test_sends_post_request_with_json_body(self) -> None:
        client = self.create_client(httpx.Response(200, json=[]))

        self.assertEqual(client.post_json(URL, json_body={'a': 1}, params={'b': 2}), [])
        self.assertEqual(self.requests[0].method, 'POST')
        self.assertEqual(json.loads(self.requests[0].content), {'a': 1})
        self.assertEqual(self.requests[0].url.params['b'], '2')

    def test_applies_custom_timeout(self) -> None:
        client = self.create_client(
            httpx.Response(200, json={}), timeout=httpx.Timeout(30, connect=2)
        )

        client.get_json(URL)

        timeout = self.requests[0].extensions['timeout']
        self.assertEqual((timeout['connect'], timeout['read']), (2, 30))

    def test_retries_transient_failures_with_increasing_delay(self) -> None:
        client = self.create_client(
            httpx.ConnectError, httpx.Response(503), httpx.Response(200, json={'ok': True})
        )

        self.assertEqual(client.get_json(URL), {'ok': True})
        self.assertEqual(len(self.requests), 3)
        self.assertTrue(0.25 <= self.delays[0] <= 0.5)
        self.assertTrue(0.5 <= self.delays[1] <= 1.0)

    def test_stops_after_maximum_attempts(self) -> None:
        cases = (
            (httpx.Response(502), ExternalServiceUnavailableError),
            (httpx.Response(429), ExternalServiceRateLimitedError),
            (httpx.ConnectError, ExternalServiceUnavailableError),
            (httpx.ConnectTimeout, ExternalServiceTimeoutError),
        )

        for reply, expected_error in cases:
            with self.subTest(reply=reply):
                self.requests.clear()
                error, _ = self.call_and_capture(
                    lambda: self.create_client(*[reply] * 3).get_json(URL)
                )
                self.assertIs(type(error), expected_error)
                self.assertEqual(len(self.requests), 3)

    def test_does_not_retry_permanent_failures(self) -> None:
        cases = (
            (httpx.ReadTimeout, ExternalServiceTimeoutError),
            (httpx.Response(400), UpstreamRequestRejectedError),
            (httpx.Response(401), ExternalServiceError),
            (httpx.Response(403), ExternalServiceError),
            (httpx.Response(302), ExternalServiceError),
            (httpx.Response(501), ExternalServiceUnavailableError),
            (httpx.Response(200, text='<html>'), ExternalServiceError),
        )

        for reply, expected_error in cases:
            with self.subTest(reply=reply):
                self.requests.clear()
                error, _ = self.call_and_capture(lambda: self.create_client(reply).get_json(URL))
                self.assertIs(type(error), expected_error)
                self.assertEqual(len(self.requests), 1)

    def test_retries_post_only_when_marked_safe(self) -> None:
        with self.assertRaises(ExternalServiceUnavailableError):
            self.create_client(httpx.Response(503)).post_json(URL, json_body={})
        self.assertEqual(len(self.requests), 1)

        client = self.create_client(httpx.Response(503), httpx.Response(200, json={'ok': True}))
        self.assertEqual(
            client.post_json(URL, json_body={}, is_safe_to_retry=True), {'ok': True}
        )

    def test_respects_retry_after_header(self) -> None:
        client = self.create_client(
            httpx.Response(429, headers={'Retry-After': '2'}), httpx.Response(200, json={})
        )
        client.get_json(URL)
        self.assertEqual(self.delays, [2.0])

        retry_at = format_datetime(datetime.now(UTC) + timedelta(seconds=3), usegmt=True)
        client = self.create_client(
            httpx.Response(503, headers={'Retry-After': retry_at}), httpx.Response(200, json={})
        )
        client.get_json(URL)
        self.assertTrue(1 <= self.delays[1] <= 3)

    def test_stops_when_retry_after_exceeds_maximum_delay(self) -> None:
        client = self.create_client(httpx.Response(429, headers={'Retry-After': '3600'}))

        with self.assertRaises(ExternalServiceUnavailableError):
            client.get_json(URL)
        self.assertEqual(self.delays, [])

    def test_ignores_invalid_retry_after_header(self) -> None:
        client = self.create_client(
            httpx.Response(503, headers={'Retry-After': 'later'}), httpx.Response(200, json={})
        )

        client.get_json(URL)
        self.assertEqual(len(self.delays), 1)

    def test_never_exposes_credentials_or_upstream_payloads(self) -> None:
        payload = {'message': f'rejected {SECRET}'}
        replies: tuple[Reply, ...] = (
            httpx.ConnectError,
            httpx.ReadTimeout,
            httpx.Response(400, json=payload),
            httpx.Response(401, json=payload),
            httpx.Response(500, json=payload),
        )

        for reply in replies:
            with self.subTest(reply=reply):
                client = self.create_client(reply, retry_policy=RetryPolicy(max_attempts=1))
                error, log_output = self.call_and_capture(
                    lambda: client.get_json(URL, params={'key': SECRET})
                )
                error_output = ''.join(traceback.format_exception(error))
                for text in (error.message, error_output, log_output):
                    self.assertNotIn(SECRET, text)

    def test_makes_rejection_details_available_to_providers(self) -> None:
        client = self.create_client(httpx.Response(422, json={'code': 'NO_ROUTE'}))

        with self.assertRaises(UpstreamRequestRejectedError) as context:
            client.get_json(URL)
        self.assertEqual(context.exception.status_code, 422)
        self.assertEqual(context.exception.payload, {'code': 'NO_ROUTE'})

    def test_shares_one_connection_pool(self) -> None:
        self.assertIs(get_shared_client(), get_shared_client())


class RateLimiterTests(SimpleTestCase):
    def setUp(self) -> None:
        self.now = 100.0

    def wait(self, seconds: float) -> None:
        self.now += seconds

    def create_limiter(self, max_wait_seconds: float) -> RateLimiter:
        return RateLimiter(1, max_wait_seconds, clock=lambda: self.now, sleep=self.wait)

    def test_spaces_requests(self) -> None:
        limiter = self.create_limiter(max_wait_seconds=1)

        limiter.acquire()
        self.assertEqual(self.now, 100)
        limiter.acquire()
        self.assertEqual(self.now, 101)

    def test_rejects_requests_that_would_wait_too_long(self) -> None:
        limiter = self.create_limiter(max_wait_seconds=0.5)
        limiter.acquire()

        with self.assertRaises(ExternalServiceUnavailableError):
            limiter.acquire()

        self.now += 1
        limiter.acquire()


class CallWithFallbackTests(SimpleTestCase):
    @staticmethod
    def fail_with(error: Exception) -> Callable[[], str]:
        def fail() -> str:
            raise error

        return fail

    def test_prefers_primary(self) -> None:
        self.assertEqual(call_with_fallback(lambda: 'primary', lambda: 'fallback'), 'primary')

    def test_uses_fallback_for_temporary_failures(self) -> None:
        for error in (ExternalServiceUnavailableError(), ExternalServiceTimeoutError()):
            with self.subTest(error=error.code):
                self.assertEqual(
                    call_with_fallback(self.fail_with(error), lambda: 'fallback'), 'fallback'
                )

    def test_does_not_use_fallback_for_other_failures(self) -> None:
        for error in (ExternalServiceError(), UpstreamRequestRejectedError(400, None)):
            with self.subTest(error=type(error).__name__):
                with self.assertRaises(ExternalServiceError) as context:
                    call_with_fallback(self.fail_with(error), lambda: 'fallback')
                self.assertIs(context.exception, error)

    def test_reports_primary_failure_when_no_provider_succeeds(self) -> None:
        primary_error = ExternalServiceTimeoutError()

        for fallback in (None, self.fail_with(ExternalServiceError())):
            with self.subTest(has_fallback=fallback is not None):
                with self.assertRaises(ExternalServiceTimeoutError) as context:
                    call_with_fallback(self.fail_with(primary_error), fallback)
                self.assertIs(context.exception, primary_error)
