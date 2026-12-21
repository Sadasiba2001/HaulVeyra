import logging
import re
import time
from collections.abc import Callable
from uuid import uuid4

from django.http import HttpRequest, HttpResponse
from django.utils.encoding import escape_uri_path
from rest_framework import status

from src.common.logging import current_request_id

REQUEST_ID_HEADER = 'X-Request-ID'
VALID_REQUEST_ID = re.compile(r'[A-Za-z0-9._-]{8,64}')

logger = logging.getLogger(__name__)


class RequestLoggingMiddleware:
    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request_id = resolve_request_id(request.headers.get(REQUEST_ID_HEADER, ''))
        context_token = current_request_id.set(request_id)
        started_at = time.perf_counter()
        try:
            response = self.get_response(request)
            response[REQUEST_ID_HEADER] = request_id
            logger.log(
                select_log_level(response.status_code),
                'Request completed method=%s path=%s status=%s duration_ms=%.1f',
                request.method,
                escape_uri_path(request.path),
                response.status_code,
                (time.perf_counter() - started_at) * 1000,
            )
            return response
        finally:
            current_request_id.reset(context_token)


def resolve_request_id(candidate: str) -> str:
    return candidate if VALID_REQUEST_ID.fullmatch(candidate) else uuid4().hex


def select_log_level(status_code: int) -> int:
    if status.is_server_error(status_code):
        return logging.ERROR
    if status.is_client_error(status_code):
        return logging.WARNING
    return logging.INFO
