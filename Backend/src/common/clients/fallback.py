import logging
from collections.abc import Callable

from src.common.exceptions import (
    ExternalServiceError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
)

logger = logging.getLogger(__name__)


def call_with_fallback[Result](
    primary: Callable[[], Result], fallback: Callable[[], Result] | None
) -> Result:
    try:
        return primary()
    except (ExternalServiceUnavailableError, ExternalServiceTimeoutError) as primary_error:
        if fallback is None:
            raise
        logger.warning('Using fallback provider reason=%s', primary_error.code)
        try:
            return fallback()
        except ExternalServiceError as fallback_error:
            logger.warning('Fallback provider failed reason=%s', fallback_error.code)
            raise primary_error from None
