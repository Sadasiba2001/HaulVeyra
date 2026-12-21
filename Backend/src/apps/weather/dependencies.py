from functools import lru_cache

import httpx
from django.core.cache import cache

from config.env_config import EnvironmentSettings, get_environment_settings
from src.apps.weather.providers.open_meteo_provider import OpenMeteoProvider
from src.apps.weather.services.forecast_cache import ForecastCache
from src.apps.weather.services.forecast_loader import BatchLimits, ForecastLoader
from src.apps.weather.services.weather_service import WeatherService
from src.common.clients import (
    HttpClient,
    Quota,
    QuotaLimiter,
    RetryPolicy,
    SharedQuotaLimiter,
    UnitLimiter,
    get_shared_client,
)

MINUTE_SECONDS = 60
HOUR_SECONDS = 60 * MINUTE_SECONDS
DAY_SECONDS = 24 * HOUR_SECONDS
SINGLE_ATTEMPT = RetryPolicy(max_attempts=1)


@lru_cache(maxsize=1)
def get_weather_service() -> WeatherService:
    environment = get_environment_settings()
    provider = create_open_meteo_provider(environment)
    return WeatherService(
        provider=provider,
        forecast_loader=ForecastLoader(
            provider=provider,
            cache=ForecastCache(cache, environment.weather_cache_ttl_seconds),
            quota_limiter=create_quota_limiter(environment),
            limits=BatchLimits(
                max_batch_size=environment.weather_max_batch_size,
                max_concurrent_requests=environment.weather_max_concurrent_requests,
                max_quota_wait_seconds=environment.weather_max_quota_wait_seconds,
            ),
        ),
    )


def create_quota_limiter(environment: EnvironmentSettings) -> UnitLimiter:
    quotas = (
        Quota(environment.weather_locations_per_minute, MINUTE_SECONDS),
        Quota(environment.weather_locations_per_hour, HOUR_SECONDS),
        Quota(environment.weather_locations_per_day, DAY_SECONDS),
    )
    if environment.redis_url:
        return SharedQuotaLimiter('open_meteo', quotas, cache)
    return QuotaLimiter(quotas)


def create_open_meteo_provider(environment: EnvironmentSettings) -> OpenMeteoProvider:
    return OpenMeteoProvider(
        http_client=HttpClient(
            get_shared_client(),
            'open_meteo',
            timeout=httpx.Timeout(
                environment.weather_read_timeout_seconds,
                connect=environment.http_connect_timeout_seconds,
            ),
            retry_policy=SINGLE_ATTEMPT,
        ),
        forecast_url=str(environment.open_meteo_api_url),
    )
