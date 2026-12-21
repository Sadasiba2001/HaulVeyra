import logging
from typing import Any

from django.core.exceptions import BadRequest, RequestDataTooBig, SuspiciousOperation
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, ParseError, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler
from rest_framework.views import set_rollback

from src.common.exceptions.app_exceptions import (
    ExternalServiceError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
    InvalidInputError,
    ResourceConflictError,
    ResourceNotFoundError,
    TooManyConcurrentRequestsError,
)
from src.common.exceptions.base_exception import ApplicationError
from src.common.responses import error_response

logger = logging.getLogger(__name__)

APPLICATION_ERROR_STATUS_CODES: dict[type[ApplicationError], int] = {
    ApplicationError: status.HTTP_500_INTERNAL_SERVER_ERROR,
    InvalidInputError: status.HTTP_400_BAD_REQUEST,
    ResourceNotFoundError: status.HTTP_404_NOT_FOUND,
    ResourceConflictError: status.HTTP_409_CONFLICT,
    TooManyConcurrentRequestsError: status.HTTP_429_TOO_MANY_REQUESTS,
    ExternalServiceError: status.HTTP_502_BAD_GATEWAY,
    ExternalServiceUnavailableError: status.HTTP_503_SERVICE_UNAVAILABLE,
    ExternalServiceTimeoutError: status.HTTP_504_GATEWAY_TIMEOUT,
}


class RequestTooLarge(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = 'The request body is too large.'
    default_code = 'request_too_large'


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    if isinstance(exc, ApplicationError):
        return build_application_error_response(exc)

    api_exception = translate_django_exception(exc)
    response = drf_exception_handler(api_exception, context)

    if response is None or status.is_server_error(response.status_code):
        return build_unexpected_error_response(exc, context, response)

    response.data = build_client_error_response(api_exception.detail).data
    return response


def translate_django_exception(exc: Exception) -> Exception:
    match exc:
        case Http404():
            return NotFound()
        case DjangoPermissionDenied():
            return PermissionDenied()
        case RequestDataTooBig():
            return RequestTooLarge()
        case BadRequest() | SuspiciousOperation():
            return ParseError()
        case _:
            return exc


def build_application_error_response(error: ApplicationError) -> Response:
    set_rollback()
    status_code = next(
        APPLICATION_ERROR_STATUS_CODES[error_type]
        for error_type in type(error).__mro__
        if error_type in APPLICATION_ERROR_STATUS_CODES
    )
    response = error_response({'code': error.code}, error.message, status_code)
    if isinstance(error, TooManyConcurrentRequestsError):
        response['Retry-After'] = str(error.retry_after_seconds)
    return response


def build_client_error_response(detail: Any) -> Response:
    if isinstance(detail, (dict, list)):
        return error_response(detail, 'Validation failed')
    return error_response({'code': detail.code}, str(detail))


def build_unexpected_error_response(
    exc: Exception,
    context: dict[str, Any],
    framework_response: Response | None,
) -> Response:
    logger.error(
        'Unexpected exception in %s',
        type(context.get('view')).__name__,
        exc_info=exc,
    )
    set_rollback()
    status_code = (
        status.HTTP_500_INTERNAL_SERVER_ERROR
        if framework_response is None
        else framework_response.status_code
    )
    return error_response(
        {'code': 'internal_server_error'}, 'An unexpected error occurred', status_code
    )
