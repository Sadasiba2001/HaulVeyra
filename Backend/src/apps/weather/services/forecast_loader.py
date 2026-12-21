import logging
from collections.abc import Iterable, Sequence
from concurrent.futures import Future, ThreadPoolExecutor
from contextvars import copy_context
from dataclasses import dataclass, field

from src.apps.weather.entities import ForecastWindow, HourlyForecast, WeatherIssue
from src.apps.weather.interfaces.weather_provider import WeatherProvider
from src.apps.weather.services.forecast_cache import ForecastCache
from src.common.clients import UnitLimiter
from src.common.exceptions import (
    ExternalServiceError,
    ExternalServiceRateLimitedError,
    ExternalServiceUnavailableError,
)
from src.common.execution_budget import get_remaining_seconds
from src.common.geography.polyline import Coordinate

logger = logging.getLogger(__name__)

type ForecastBatch = Future[tuple[HourlyForecast, ...]]


@dataclass(frozen=True, slots=True)
class BatchLimits:
    max_batch_size: int
    max_concurrent_requests: int
    max_quota_wait_seconds: float


@dataclass(slots=True)
class LoadedForecasts:
    forecasts: dict[Coordinate, HourlyForecast] = field(default_factory=dict)
    issues: dict[Coordinate, WeatherIssue] = field(default_factory=dict)


class ForecastLoader:
    def __init__(
        self,
        provider: WeatherProvider,
        cache: ForecastCache,
        quota_limiter: UnitLimiter,
        limits: BatchLimits,
    ) -> None:
        self._provider = provider
        self._cache = cache
        self._quota_limiter = quota_limiter
        self._limits = limits

    def load(self, locations: Iterable[Coordinate], window: ForecastWindow) -> LoadedForecasts:
        distinct_locations = tuple(dict.fromkeys(locations))
        loaded = LoadedForecasts(self._cache.get_many(distinct_locations, window))
        missing_locations = [
            location for location in distinct_locations if location not in loaded.forecasts
        ]
        logger.info(
            'Loading forecasts distinct_locations=%s cached_locations=%s',
            len(distinct_locations),
            len(loaded.forecasts),
        )
        if missing_locations:
            self._fetch(missing_locations, window, loaded)
        return loaded

    def _fetch(
        self, locations: Sequence[Coordinate], window: ForecastWindow, loaded: LoadedForecasts
    ) -> None:
        with ThreadPoolExecutor(self._limits.max_concurrent_requests) as executor:
            batches: list[tuple[Sequence[Coordinate], ForecastBatch]] = []
            while locations and (granted_count := self._acquire_quota(len(locations))):
                batch, locations = locations[:granted_count], locations[granted_count:]
                request = executor.submit(
                    copy_context().run, self._request_forecasts, batch, window
                )
                batches.append((batch, request))
        if locations:
            issue = (
                WeatherIssue.QUOTA_EXHAUSTED
                if get_remaining_seconds() > 0
                else WeatherIssue.TIME_LIMIT_REACHED
            )
            logger.warning('Weather not requested locations=%s reason=%s', len(locations), issue)
            loaded.issues.update(dict.fromkeys(locations, issue))
        for batch, request in batches:
            self._collect(batch, request, window, loaded)

    def _request_forecasts(
        self, batch: Sequence[Coordinate], window: ForecastWindow
    ) -> tuple[HourlyForecast, ...]:
        try:
            return self._provider.get_forecasts(batch, window)
        except ExternalServiceRateLimitedError:
            raise
        except ExternalServiceUnavailableError:
            if self._quota_limiter.acquire_up_to(len(batch), 0) < len(batch):
                raise
            return self._provider.get_forecasts(batch, window)

    def _acquire_quota(self, location_count: int) -> int:
        remaining_seconds = get_remaining_seconds()
        if remaining_seconds <= 0:
            return 0
        return self._quota_limiter.acquire_up_to(
            min(location_count, self._limits.max_batch_size),
            min(self._limits.max_quota_wait_seconds, remaining_seconds),
        )

    def _collect(
        self,
        batch: Sequence[Coordinate],
        request: ForecastBatch,
        window: ForecastWindow,
        loaded: LoadedForecasts,
    ) -> None:
        try:
            forecasts = dict(zip(batch, request.result(), strict=True))
        except ExternalServiceError as error:
            logger.warning(
                'Weather batch failed locations=%s reason=%s', len(batch), error.code
            )
            issue = (
                WeatherIssue.QUOTA_EXHAUSTED
                if isinstance(error, ExternalServiceRateLimitedError)
                else WeatherIssue.PROVIDER_UNAVAILABLE
            )
            loaded.issues.update(dict.fromkeys(batch, issue))
            return
        self._cache.set_many(
            {
                location: forecast
                for location, forecast in forecasts.items()
                if forecast.is_complete_for(window)
            },
            window,
        )
        loaded.forecasts.update(forecasts)
