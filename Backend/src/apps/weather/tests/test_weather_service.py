import threading
import time
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from django.core.cache.backends.locmem import LocMemCache
from django.test import SimpleTestCase

from src.apps.weather.entities import (
    ArrivalPoint,
    ForecastFreshness,
    HourlyForecast,
    WeatherIssue,
    WeatherStatus,
)
from src.apps.weather.services.forecast_cache import ForecastCache
from src.apps.weather.services.forecast_loader import BatchLimits, ForecastLoader
from src.apps.weather.services.weather_service import WeatherService
from src.apps.weather.tests.factories import RETRIEVED_AT, FakeWeatherProvider
from src.common.clients import Quota, QuotaLimiter
from src.common.exceptions import (
    ExternalServiceRateLimitedError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
)
from src.common.execution_budget import execution_budget
from src.common.logging.request_context import current_request_id

DEPARTURE = datetime(2026, 1, 31, 14, tzinfo=UTC)


def create_points(count: int, start_latitude: float = 40) -> list[ArrivalPoint]:
    return [
        ArrivalPoint((start_latitude + index / 100, -90.0), DEPARTURE + timedelta(minutes=index))
        for index in range(count)
    ]


class WeatherServiceTests(SimpleTestCase):
    def setUp(self) -> None:
        self.cache = LocMemCache(self.id(), {})
        self.addCleanup(self.cache.clear)

    def create_service(
        self,
        provider: FakeWeatherProvider,
        *,
        max_batch_size: int = 500,
        locations_per_minute: int = 600,
        max_concurrent_requests: int = 2,
    ) -> WeatherService:
        loader = ForecastLoader(
            provider,
            ForecastCache(self.cache, 60),
            QuotaLimiter((Quota(locations_per_minute, 60),)),
            BatchLimits(max_batch_size, max_concurrent_requests, 0),
        )
        return WeatherService(provider, loader)

    def test_selects_weather_at_each_arrival_time(self) -> None:
        points = [
            ArrivalPoint((40, -90), DEPARTURE),
            ArrivalPoint((41, -90), DEPARTURE + timedelta(hours=5)),
        ]

        report = self.create_service(FakeWeatherProvider()).get_arrival_weather(points)

        self.assertEqual([weather.wind_speed_mph for weather in report.arrivals], [14, 19])
        self.assertEqual(report.provider, 'fake')
        self.assertEqual(report.attributions, (FakeWeatherProvider.attribution,))

    def test_returns_empty_report_without_points(self) -> None:
        provider = FakeWeatherProvider()

        self.assertEqual(self.create_service(provider).get_arrival_weather([]).arrivals, ())
        self.assertEqual(provider.batches, [])

    def test_deduplicates_equivalent_locations(self) -> None:
        provider = FakeWeatherProvider()
        points = [
            ArrivalPoint((40.001, -90.001), DEPARTURE),
            ArrivalPoint((39.999, -89.999), DEPARTURE + timedelta(hours=3)),
        ]

        report = self.create_service(provider).get_arrival_weather(points)

        self.assertEqual(provider.batches, [[(40.0, -90.0)]])
        self.assertEqual([weather.wind_speed_mph for weather in report.arrivals], [14, 17])

    def test_requests_whole_days_covering_the_48_hour_timeline(self) -> None:
        provider = FakeWeatherProvider()

        self.create_service(provider).get_arrival_weather(create_points(1))

        self.assertEqual(provider.windows[0].start, datetime(2026, 1, 31, tzinfo=UTC))
        self.assertEqual(provider.windows[0].end, datetime(2026, 2, 2, 23, tzinfo=UTC))

    def test_extends_window_for_trips_longer_than_48_hours(self) -> None:
        provider = FakeWeatherProvider()
        points = [
            ArrivalPoint((40, -90), DEPARTURE),
            ArrivalPoint((41, -90), DEPARTURE + timedelta(hours=57, minutes=30)),
        ]

        self.create_service(provider).get_arrival_weather(points)

        self.assertEqual(provider.windows[0].end, datetime(2026, 2, 3, 23, tzinfo=UTC))

    def test_splits_large_requests_into_batches(self) -> None:
        provider = FakeWeatherProvider()

        report = self.create_service(provider, max_batch_size=100).get_arrival_weather(
            create_points(250)
        )

        self.assertEqual(sorted(len(batch) for batch in provider.batches), [50, 100, 100])
        self.assertTrue(
            all(weather.status is WeatherStatus.AVAILABLE for weather in report.arrivals)
        )

    def test_limits_concurrent_requests(self) -> None:
        active_requests: list[int] = []
        peaks: list[int] = []
        lock = threading.Lock()

        class SlowProvider(FakeWeatherProvider):
            def get_forecasts(
                self, locations: Sequence[tuple[float, float]], window: object
            ) -> tuple[HourlyForecast, ...]:
                with lock:
                    active_requests.append(1)
                    peaks.append(len(active_requests))
                threading.Event().wait(0.01)
                with lock:
                    active_requests.pop()
                return super().get_forecasts(locations, window)

        self.create_service(SlowProvider(), max_batch_size=10).get_arrival_weather(
            create_points(100)
        )

        self.assertLessEqual(max(peaks), 2)

    def test_reuses_cached_forecasts_for_other_hours(self) -> None:
        provider = FakeWeatherProvider()
        service = self.create_service(provider)
        service.get_arrival_weather([ArrivalPoint((40, -90), DEPARTURE)])

        report = service.get_arrival_weather(
            [ArrivalPoint((40, -90), DEPARTURE + timedelta(hours=4))]
        )

        self.assertEqual(len(provider.batches), 1)
        self.assertEqual(report.arrivals[0].wind_speed_mph, 18)

    def test_refreshes_cache_when_a_later_window_is_needed(self) -> None:
        provider = FakeWeatherProvider()
        service = self.create_service(provider)
        service.get_arrival_weather([ArrivalPoint((40, -90), DEPARTURE)])

        service.get_arrival_weather([ArrivalPoint((40, -90), DEPARTURE + timedelta(days=2))])

        self.assertEqual(len(provider.batches), 2)

    def test_returns_partial_results_when_quota_is_exhausted(self) -> None:
        provider = FakeWeatherProvider()
        service = self.create_service(provider, locations_per_minute=60)

        report = service.get_arrival_weather(create_points(100))

        self.assertEqual(sum(len(batch) for batch in provider.batches), 60)
        self.assertTrue(
            all(weather.status is WeatherStatus.AVAILABLE for weather in report.arrivals[:60])
        )
        self.assertEqual(
            {(weather.status, weather.issue) for weather in report.arrivals[60:]},
            {(WeatherStatus.UNAVAILABLE, WeatherIssue.QUOTA_EXHAUSTED)},
        )
        self.assertIn('40 checkpoint(s): the weather request limit', report.warnings[0])

    def test_provider_failure_only_affects_its_batch(self) -> None:
        cases = (
            (ExternalServiceTimeoutError(), WeatherIssue.PROVIDER_UNAVAILABLE),
            (ExternalServiceRateLimitedError(), WeatherIssue.QUOTA_EXHAUSTED),
        )

        for error, expected_issue in cases:
            with self.subTest(error=type(error).__name__):
                self.cache.clear()
                provider = FakeWeatherProvider(failures=[error, None])
                service = self.create_service(
                    provider, max_batch_size=10, max_concurrent_requests=1
                )

                arrivals = service.get_arrival_weather(create_points(20)).arrivals

                self.assertEqual(
                    {weather.issue for weather in arrivals[:10]},
                    {expected_issue},
                )
                self.assertEqual(
                    {weather.status for weather in arrivals[10:]}, {WeatherStatus.AVAILABLE}
                )

    def test_retries_a_temporary_failure_once(self) -> None:
        provider = FakeWeatherProvider(failures=[ExternalServiceUnavailableError()] * 3)

        arrivals = self.create_service(provider).get_arrival_weather(create_points(2)).arrivals

        self.assertEqual(len(provider.batches), 2)
        self.assertEqual({item.issue for item in arrivals}, {WeatherIssue.PROVIDER_UNAVAILABLE})

    def test_counts_retries_against_the_quota(self) -> None:
        provider = FakeWeatherProvider(failures=[ExternalServiceUnavailableError()])
        service = self.create_service(provider, locations_per_minute=15)

        arrivals = service.get_arrival_weather(create_points(10)).arrivals

        self.assertEqual(len(provider.batches), 1)
        self.assertEqual({item.issue for item in arrivals}, {WeatherIssue.PROVIDER_UNAVAILABLE})

    def test_never_exceeds_the_quota_across_concurrent_trips(self) -> None:
        provider = FakeWeatherProvider()
        service = self.create_service(provider, locations_per_minute=100)

        with ThreadPoolExecutor(8) as executor:
            reports = list(
                executor.map(
                    lambda trip: service.get_arrival_weather(create_points(30, 20 + trip)),
                    range(8),
                )
            )

        self.assertEqual(sum(len(batch) for batch in provider.batches), 100)
        available = [
            item
            for report in reports
            for item in report.arrivals
            if item.status is WeatherStatus.AVAILABLE
        ]
        self.assertEqual(len(available), 100)

    def test_does_not_cache_failures(self) -> None:
        provider = FakeWeatherProvider(failures=[ExternalServiceTimeoutError()])
        service = self.create_service(provider)
        service.get_arrival_weather(create_points(1))

        report = service.get_arrival_weather(create_points(1))

        self.assertEqual(report.arrivals[0].status, WeatherStatus.AVAILABLE)

    def test_does_not_cache_incomplete_forecasts(self) -> None:
        missing_hour = (0.0,) * 60 + (None,) + (0.0,) * 11
        short_series = (0.0,) * 10
        cases = {
            'missing value': {'rain_in': missing_hour},
            'truncated forecast': {
                name: short_series
                for name in (
                    'wind_speed_mph',
                    'wind_gust_mph',
                    'rain_in',
                    'showers_in',
                    'snowfall_in',
                )
            },
        }

        for name, overrides in cases.items():
            with self.subTest(name=name):
                self.cache.clear()
                provider = FakeWeatherProvider(**overrides)
                service = self.create_service(provider)
                service.get_arrival_weather(create_points(1))
                service.get_arrival_weather(create_points(1))
                self.assertEqual(len(provider.batches), 2)

    def test_expired_forecasts_are_requested_again(self) -> None:
        provider = FakeWeatherProvider()
        service = self.create_service(provider)
        service.get_arrival_weather(create_points(1))

        with patch('time.time', return_value=time.time() + 61):
            service.get_arrival_weather(create_points(1))

        self.assertEqual(len(provider.batches), 2)

    def test_does_not_request_weather_after_the_time_limit(self) -> None:
        provider = FakeWeatherProvider()

        with execution_budget(0):
            report = self.create_service(provider).get_arrival_weather(create_points(2))

        self.assertEqual(provider.batches, [])
        self.assertEqual(
            {item.issue for item in report.arrivals}, {WeatherIssue.TIME_LIMIT_REACHED}
        )
        self.assertIsNone(report.freshness)

    def test_reports_forecast_freshness(self) -> None:
        report = self.create_service(FakeWeatherProvider()).get_arrival_weather(create_points(2))

        self.assertEqual(report.freshness, ForecastFreshness(RETRIEVED_AT, RETRIEVED_AT))

    def test_keeps_request_id_in_worker_threads(self) -> None:
        request_ids: list[str] = []

        class RecordingProvider(FakeWeatherProvider):
            def get_forecasts(
                self, locations: Sequence[tuple[float, float]], window: object
            ) -> tuple[HourlyForecast, ...]:
                request_ids.append(current_request_id.get())
                return super().get_forecasts(locations, window)

        token = current_request_id.set('trip-request')
        self.addCleanup(current_request_id.reset, token)

        self.create_service(RecordingProvider()).get_arrival_weather(create_points(1))

        self.assertEqual(request_ids, ['trip-request'])
