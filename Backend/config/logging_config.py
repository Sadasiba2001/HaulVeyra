import logging
from typing import Any

from pydantic import SecretStr

from config.env_config import get_environment_settings
from src.common.logging import RedactingFormatter

LOG_FORMAT = '%(asctime)s %(levelname)s %(name)s [%(request_id)s] %(message)s'
TIMESTAMP_FORMAT = '%Y-%m-%dT%H:%M:%SZ'


def create_redacting_formatter() -> RedactingFormatter:
    secrets = [
        value.get_secret_value()
        for _, value in get_environment_settings()
        if isinstance(value, SecretStr)
    ]
    return RedactingFormatter(LOG_FORMAT, TIMESTAMP_FORMAT, secrets)


def has_exception_details(record: logging.LogRecord) -> bool:
    return bool(record.exc_info)


def build_logging_config(log_level: str) -> dict[str, Any]:
    return {
        'version': 1,
        'disable_existing_loggers': False,
        'filters': {
            'request_id': {'()': 'src.common.logging.RequestIdFilter'},
            'has_exception_details': {
                '()': 'django.utils.log.CallbackFilter',
                'callback': has_exception_details,
            },
        },
        'formatters': {
            'redacting': {'()': 'config.logging_config.create_redacting_formatter'},
        },
        'handlers': {
            'console': {
                'class': 'logging.StreamHandler',
                'formatter': 'redacting',
                'filters': ['request_id'],
            },
            'discard': {'class': 'logging.NullHandler'},
        },
        'root': {'handlers': ['console'], 'level': 'WARNING'},
        'loggers': {
            'src': {'level': log_level},
            'django': {'handlers': [], 'level': 'INFO', 'propagate': True},
            'django.request': {'filters': ['has_exception_details']},
            'django.server': {'handlers': ['discard'], 'propagate': False},
            'httpx': {'level': 'WARNING'},
            'httpcore': {'level': 'WARNING'},
        },
    }
