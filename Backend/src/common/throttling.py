import math
import threading

from django.core.cache import caches
from django.utils.connection import ConnectionProxy
from django.views import View
from rest_framework.request import Request
from rest_framework.throttling import ScopedRateThrottle

THROTTLING_CACHE_ALIAS = 'throttling'


class ClientRateThrottle(ScopedRateThrottle):
    cache = ConnectionProxy(caches, THROTTLING_CACHE_ALIAS)
    _lock = threading.Lock()

    def allow_request(self, request: Request, view: View) -> bool:
        with self._lock:
            return super().allow_request(request, view)

    def wait(self) -> float | None:
        wait_seconds = super().wait()
        return None if wait_seconds is None else math.ceil(wait_seconds)
