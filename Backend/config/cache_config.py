from importlib.util import find_spec
from typing import Any

from django.core.exceptions import ImproperlyConfigured

WEATHER_CACHE_MAX_ENTRIES = 5_000
THROTTLING_CACHE_MAX_ENTRIES = 20_000


def build_cache_config(redis_url: str | None) -> dict[str, dict[str, Any]]:
    if redis_url is None:
        return {
            'default': build_local_cache('default', WEATHER_CACHE_MAX_ENTRIES),
            'throttling': build_local_cache('throttling', THROTTLING_CACHE_MAX_ENTRIES),
        }
    if find_spec('redis') is None:
        raise ImproperlyConfigured('REDIS_URL requires the redis package to be installed')
    return {
        alias: {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': redis_url,
            'KEY_PREFIX': alias,
        }
        for alias in ('default', 'throttling')
    }


def build_local_cache(name: str, max_entries: int) -> dict[str, Any]:
    return {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': name,
        'OPTIONS': {'MAX_ENTRIES': max_entries},
    }
