import logging
import re
import time
from collections.abc import Iterable
from urllib.parse import quote

REDACTED = '[REDACTED]'
MINIMUM_SECRET_LENGTH = 6

SENSITIVE_TEXT_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r'(https?://)[^\s/@\'"]+@', re.IGNORECASE), rf'\1{REDACTED}@'),
    (re.compile(r'(https?://[^\s?\'"<>]+)\?[^\s\'"<>]*', re.IGNORECASE), rf'\1?{REDACTED}'),
    (
        re.compile(
            r'\b((?:proxy-)?authorization|(?:set-)?cookie)\b([\'"]?\s*[:=]\s*).+',
            re.IGNORECASE,
        ),
        rf'\1\2{REDACTED}',
    ),
    (re.compile(r'\b(bearer)\s+[^\s\'",]+', re.IGNORECASE), rf'\1 {REDACTED}'),
    (
        re.compile(
            r'\b((?:[a-z0-9]+[_-])*(?:key|apikey|token|secret|password))\b'
            r'([\'"]?\s*[:=]\s*)(?:\'[^\']*\'|"[^"]*"|[^\s&,;}\'"]+)',
            re.IGNORECASE,
        ),
        rf'\1\2{REDACTED}',
    ),
)


class RedactingFormatter(logging.Formatter):
    converter = time.gmtime

    def __init__(self, fmt: str, datefmt: str, secrets: Iterable[str]) -> None:
        super().__init__(fmt, datefmt)
        usable_secrets = {secret for secret in secrets if len(secret) >= MINIMUM_SECRET_LENGTH}
        self._secrets = usable_secrets | {quote(secret, safe='') for secret in usable_secrets}

    def format(self, record: logging.LogRecord) -> str:
        text = super().format(record)
        for secret in self._secrets:
            text = text.replace(secret, REDACTED)
        for pattern, replacement in SENSITIVE_TEXT_PATTERNS:
            text = pattern.sub(replacement, text)
        return text
