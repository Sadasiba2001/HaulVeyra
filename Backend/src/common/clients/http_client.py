import atexit
import logging
import math
import random
import time
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from functools import lru_cache
from itertools import count
from typing import Any

import httpx

from config.env_config import get_environment_settings
from src.common.clients.rate_limiter import RateLimiter
from src.common.exceptions import (
    ApplicationError,
    ExternalServiceError,
    ExternalServiceRateLimitedError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
)
from src.common.execution_budget import get_remaining_seconds

TRANSIENT_STATUS_CODES = frozenset(
    {
        httpx.codes.REQUEST_TIMEOUT,
        httpx.codes.TOO_MANY_REQUESTS,
        httpx.codes.INTERNAL_SERVER_ERROR,
        httpx.codes.BAD_GATEWAY,
        httpx.codes.SERVICE_UNAVAILABLE,
        httpx.codes.GATEWAY_TIMEOUT,
    }
)
KEEPALIVE_EXPIRY_SECONDS = 60
AUTHENTICATION_STATUS_CODES = frozenset({httpx.codes.UNAUTHORIZED, httpx.codes.FORBIDDEN})

logger = logging.getLogger(__name__)


class UpstreamRequestRejectedError(ExternalServiceError):
    def __init__(self, status_code: int, payload: Any) -> None:
        super().__init__()
        self.status_code = status_code
        self.payload = payload


class BudgetedStream(httpx.SyncByteStream):
    def __init__(self, stream: httpx.SyncByteStream) -> None:
        self._stream = stream

    def __iter__(self) -> Iterator[bytes]:
        for chunk in self._stream:
            if get_remaining_seconds() <= 0:
                raise httpx.ReadTimeout('Execution budget expired')
            yield chunk

    def close(self) -> None:
        self._stream.close()


class TransientFailure(Exception):
    def __init__(self, error: ApplicationError, retry_after_seconds: float | None = None) -> None:
        super().__init__()
        self.error = error
        self.retry_after_seconds = retry_after_seconds


@dataclass(frozen=True, slots=True)
class RetryPolicy:
    max_attempts: int = 3
    base_delay_seconds: float = 0.5
    max_delay_seconds: float = 4.0

    def get_delay_seconds(self, attempt: int, retry_after_seconds: float | None) -> float | None:
        if retry_after_seconds is not None:
            return retry_after_seconds if retry_after_seconds <= self.max_delay_seconds else None
        delay = min(self.max_delay_seconds, self.base_delay_seconds * 2 ** (attempt - 1))
        return random.uniform(delay / 2, delay)


class HttpClient:
    def __init__(
        self,
        client: httpx.Client,
        service_name: str,
        *,
        timeout: httpx.Timeout | None = None,
        retry_policy: RetryPolicy = RetryPolicy(),
        rate_limiter: RateLimiter | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._client = client
        self._service_name = service_name
        self._timeout = timeout or client.timeout
        self._retry_policy = retry_policy
        self._rate_limiter = rate_limiter
        self._sleep = sleep

    def get_json(
        self,
        url: str,
        *,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> Any:
        request = self._client.build_request(
            'GET', url, params=params, headers=headers, timeout=self._timeout
        )
        return self._send_with_retries(request, self._retry_policy.max_attempts)

    def post_json(
        self,
        url: str,
        *,
        json_body: Any,
        params: Mapping[str, Any] | None = None,
        headers: Mapping[str, str] | None = None,
        is_safe_to_retry: bool = False,
    ) -> Any:
        request = self._client.build_request(
            'POST', url, json=json_body, params=params, headers=headers, timeout=self._timeout
        )
        return self._send_with_retries(
            request, self._retry_policy.max_attempts if is_safe_to_retry else 1
        )

    def post_form(
        self, url: str, *, form: Mapping[str, Any], is_safe_to_retry: bool = False
    ) -> Any:
        request = self._client.build_request('POST', url, data=form, timeout=self._timeout)
        return self._send_with_retries(
            request, self._retry_policy.max_attempts if is_safe_to_retry else 1
        )

    def _send_with_retries(self, request: httpx.Request, max_attempts: int) -> Any:
        for attempt in count(1):
            try:
                return self._parse_response(self._send(request, attempt))
            except TransientFailure as failure:
                delay = self._retry_policy.get_delay_seconds(attempt, failure.retry_after_seconds)
                if attempt >= max_attempts or delay is None or delay >= get_remaining_seconds():
                    raise failure.error from None
                self._sleep(delay)

    def _send(self, request: httpx.Request, attempt: int) -> httpx.Response:
        if self._rate_limiter:
            self._rate_limiter.acquire()
        apply_execution_budget(request)

        started_at = time.perf_counter()
        try:
            response = self._receive(request)
        except (httpx.ReadTimeout, httpx.WriteTimeout) as error:
            self._log_failure(request, attempt, started_at, error)
            raise ExternalServiceTimeoutError() from None
        except httpx.TimeoutException as error:
            self._log_failure(request, attempt, started_at, error)
            raise TransientFailure(ExternalServiceTimeoutError()) from None
        except httpx.TransportError as error:
            self._log_failure(request, attempt, started_at, error)
            raise TransientFailure(ExternalServiceUnavailableError()) from None
        except httpx.RequestError as error:
            self._log_failure(request, attempt, started_at, error)
            raise ExternalServiceError() from None

        logger.log(
            logging.INFO if response.is_success else logging.WARNING,
            'External request completed '
            'service=%s method=%s status=%s attempt=%s duration_ms=%.1f',
            self._service_name,
            request.method,
            response.status_code,
            attempt,
            get_elapsed_milliseconds(started_at),
        )
        return response

    def _receive(self, request: httpx.Request) -> httpx.Response:
        response = self._client.send(request, stream=True)
        try:
            response.stream = BudgetedStream(response.stream)
            response.read()
        finally:
            response.close()
        return response

    def _log_failure(
        self, request: httpx.Request, attempt: int, started_at: float, error: httpx.RequestError
    ) -> None:
        logger.warning(
            'External request failed service=%s method=%s error=%s attempt=%s duration_ms=%.1f',
            self._service_name,
            request.method,
            type(error).__name__,
            attempt,
            get_elapsed_milliseconds(started_at),
        )

    def _parse_response(self, response: httpx.Response) -> Any:
        if response.is_success:
            return self._parse_json(response)
        if response.status_code in TRANSIENT_STATUS_CODES:
            is_rate_limited = response.status_code == httpx.codes.TOO_MANY_REQUESTS
            raise TransientFailure(
                ExternalServiceRateLimitedError()
                if is_rate_limited
                else ExternalServiceUnavailableError(),
                parse_retry_after(response.headers.get('Retry-After')),
            )
        if response.is_server_error:
            raise ExternalServiceUnavailableError()
        if response.status_code in AUTHENTICATION_STATUS_CODES:
            logger.error('External service rejected credentials service=%s', self._service_name)
            raise ExternalServiceError()
        if response.is_client_error:
            raise UpstreamRequestRejectedError(response.status_code, read_error_payload(response))
        raise ExternalServiceError()

    def _parse_json(self, response: httpx.Response) -> Any:
        try:
            return response.json()
        except ValueError:
            logger.error('External service returned invalid JSON service=%s', self._service_name)
            raise ExternalServiceError() from None


def apply_execution_budget(request: httpx.Request) -> None:
    remaining_seconds = get_remaining_seconds()
    if remaining_seconds <= 0:
        raise ExternalServiceTimeoutError()
    if math.isfinite(remaining_seconds):
        request.extensions['timeout'] = {
            phase: remaining_seconds if limit is None else min(limit, remaining_seconds)
            for phase, limit in request.extensions['timeout'].items()
        }


def get_elapsed_milliseconds(started_at: float) -> float:
    return (time.perf_counter() - started_at) * 1000


def read_error_payload(response: httpx.Response) -> Any:
    try:
        return response.json()
    except ValueError:
        return None


def parse_retry_after(value: str | None) -> float | None:
    if value is None:
        return None
    if value.strip().isdecimal():
        return float(value)
    try:
        retry_at = parsedate_to_datetime(value)
    except ValueError:
        return None
    if retry_at.tzinfo is None:
        retry_at = retry_at.replace(tzinfo=UTC)
    return max(0.0, (retry_at - datetime.now(UTC)).total_seconds())


@lru_cache(maxsize=1)
def get_shared_client() -> httpx.Client:
    environment = get_environment_settings()
    client = httpx.Client(
        timeout=httpx.Timeout(
            environment.http_read_timeout_seconds,
            connect=environment.http_connect_timeout_seconds,
        ),
        headers={'User-Agent': environment.external_api_user_agent},
        limits=httpx.Limits(keepalive_expiry=KEEPALIVE_EXPIRY_SECONDS),
    )
    atexit.register(client.close)
    return client
