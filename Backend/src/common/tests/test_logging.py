import io
import logging
from typing import Any
from unittest.mock import patch

from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase

from config.logging_config import (
    LOG_FORMAT,
    TIMESTAMP_FORMAT,
    build_logging_config,
    has_exception_details,
)
from src.common.logging import RedactingFormatter, RequestIdFilter, current_request_id
from src.common.logging.request_context import NO_REQUEST_ID
from src.common.middleware import RequestLoggingMiddleware

CONFIGURED_SECRET = 'configured/secret+value'
MIDDLEWARE_LOGGER = 'src.common.middleware.request_logging'


class RedactingFormatterTests(SimpleTestCase):
    def setUp(self) -> None:
        self.output = io.StringIO()
        handler = logging.StreamHandler(self.output)
        handler.setFormatter(
            RedactingFormatter(LOG_FORMAT, TIMESTAMP_FORMAT, [CONFIGURED_SECRET])
        )
        handler.addFilter(RequestIdFilter())
        self.logger = logging.Logger('test.logger')
        self.logger.addHandler(handler)

    def test_includes_standard_fields(self) -> None:
        self.logger.warning('Something happened')

        self.assertRegex(
            self.output.getvalue(),
            r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ WARNING test\.logger \[-\] Something happened\n$',
        )

    def test_redacts_sensitive_text(self) -> None:
        sensitive_messages = (
            f'Provider rejected {CONFIGURED_SECRET}',
            'Provider rejected configured%2Fsecret%2Bvalue',
            'GET https://api.example.com/v1?text=Main+St&apiKey=hidden-value failed',
            'GET https://user:hidden-value@api.example.com/v1 failed',
            'Authorization: Basic hidden-value',
            "{'Authorization': 'Bearer hidden-value', 'Cookie': 'sessionid=hidden-value'}",
            'Set-Cookie: sessionid=hidden-value; Path=/',
            'sent bearer hidden-value',
            'api_key=hidden-value',
            '"tomtom_api_key": "hidden-value"',
            'password = hidden-value',
        )

        for message in sensitive_messages:
            with self.subTest(message=message):
                self.output.seek(0)
                self.output.truncate()
                self.logger.error('%s', message)
                output = self.output.getvalue()
                self.assertIn('[REDACTED]', output)
                for secret in ('hidden-value', CONFIGURED_SECRET, 'configured%2Fsecret%2Bvalue'):
                    self.assertNotIn(secret, output)

    def test_redacts_credentials_in_chained_stack_traces(self) -> None:
        try:
            try:
                raise ValueError('https://api.example.com/route?key=hidden-value')
            except ValueError as error:
                raise RuntimeError(f'Failed with {CONFIGURED_SECRET}') from error
        except RuntimeError:
            self.logger.exception('Unexpected exception')

        output = self.output.getvalue()
        self.assertIn('Traceback', output)
        self.assertIn('https://api.example.com/route?[REDACTED]', output)
        self.assertNotIn('hidden-value', output)
        self.assertNotIn(CONFIGURED_SECRET, output)

    def test_keeps_ordinary_text(self) -> None:
        self.logger.info('Loaded 3 routes for monkey business: status=200')

        self.assertIn('Loaded 3 routes for monkey business: status=200', self.output.getvalue())


class LoggingConfigTests(SimpleTestCase):
    def test_applies_requested_application_level(self) -> None:
        for level in ('DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL'):
            with self.subTest(level=level):
                config = build_logging_config(level)
                self.assertEqual(config['loggers']['src']['level'], level)

    def test_uses_single_console_handler(self) -> None:
        self.assertEqual(len(logging.getLogger().handlers), 1)
        self.assertEqual(logging.getLogger('django').handlers, [])
        self.assertEqual(logging.getLogger('src').handlers, [])

    def test_suppresses_http_library_request_urls(self) -> None:
        for logger_name in ('httpx', 'httpcore'):
            with self.subTest(logger=logger_name):
                self.assertFalse(logging.getLogger(logger_name).isEnabledFor(logging.INFO))

    def test_keeps_only_django_request_records_with_exceptions(self) -> None:
        record = logging.LogRecord('django.request', logging.ERROR, '', 1, 'failed', (), None)
        self.assertFalse(has_exception_details(record))

        error = ValueError()
        record.exc_info = (ValueError, error, None)
        self.assertTrue(has_exception_details(record))


class UnexpectedExceptionLoggingTests(SimpleTestCase):
    def test_logs_unexpected_exception_once_without_credentials(self) -> None:
        output = io.StringIO()
        (console_handler,) = logging.getLogger().handlers
        original_stream = console_handler.setStream(output)
        self.addCleanup(console_handler.setStream, original_stream)

        with patch(
            'src.apps.health.controllers.health_controller.get_service_health',
            side_effect=RuntimeError('https://api.example.com/route?key=hidden-value'),
        ):
            response = self.client.get(
                '/api/v1/health/', headers={'X-Request-ID': 'crash-request'}
            )

        self.assertEqual(response.status_code, 500)
        self.assertNotIn(b'hidden-value', response.content)
        log_output = output.getvalue()
        self.assertEqual(log_output.count('Traceback'), 1)
        self.assertEqual(log_output.count('[crash-request]'), 2)
        self.assertNotIn('hidden-value', log_output)


class RequestLoggingMiddlewareTests(SimpleTestCase):
    def setUp(self) -> None:
        self.factory = RequestFactory()

    def send(self, path: str = '/', status: int = 200, **headers: Any) -> tuple[HttpResponse, str]:
        def get_response(request: Any) -> HttpResponse:
            self.request_id_in_view = current_request_id.get()
            return HttpResponse('response-body', status=status)

        with self.assertLogs(MIDDLEWARE_LOGGER, 'INFO') as logs:
            response = RequestLoggingMiddleware(get_response)(
                self.factory.post(path, {'field': 'request-body'}, headers=headers)
            )
        self.assertEqual(len(logs.output), 1)
        return response, logs.output[0]

    def test_generates_request_id(self) -> None:
        first_response, _ = self.send()
        second_response, _ = self.send()

        self.assertRegex(first_response['X-Request-ID'], r'^[0-9a-f]{32}$')
        self.assertNotEqual(first_response['X-Request-ID'], second_response['X-Request-ID'])

    def test_reuses_valid_request_id(self) -> None:
        response, _ = self.send(**{'X-Request-ID': 'client-request.42'})

        self.assertEqual(response['X-Request-ID'], 'client-request.42')
        self.assertEqual(self.request_id_in_view, 'client-request.42')
        self.assertEqual(current_request_id.get(), NO_REQUEST_ID)

    def test_replaces_invalid_request_id(self) -> None:
        invalid_ids = ('short', 'a' * 65, 'has spaces inside', 'line\nbreak-id', '<script>alert')
        for request_id in invalid_ids:
            with self.subTest(request_id=request_id):
                response, _ = self.send(**{'X-Request-ID': request_id})
                self.assertRegex(response['X-Request-ID'], r'^[0-9a-f]{32}$')

    def test_logs_request_summary_without_sensitive_details(self) -> None:
        _, output = self.send(
            '/api/items/?apiKey=hidden-value',
            Authorization='Bearer hidden-value',
            Cookie='sessionid=hidden-value',
        )

        self.assertRegex(
            output, r'method=POST path=/api/items/ status=200 duration_ms=\d+\.\d$'
        )
        for text in ('hidden-value', 'request-body', 'response-body'):
            self.assertNotIn(text, output)

    def test_escapes_line_breaks_in_path(self) -> None:
        _, output = self.send('/api/%0AERROR forged')

        self.assertNotIn('\n', output)

    def test_selects_level_from_response_status(self) -> None:
        for status, level in ((200, 'INFO'), (404, 'WARNING'), (503, 'ERROR')):
            with self.subTest(status=status):
                _, output = self.send(status=status)
                self.assertTrue(output.startswith(level))
