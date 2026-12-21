import logging
from contextvars import ContextVar

NO_REQUEST_ID = '-'

current_request_id: ContextVar[str] = ContextVar('current_request_id', default=NO_REQUEST_ID)


class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = current_request_id.get()
        return True
