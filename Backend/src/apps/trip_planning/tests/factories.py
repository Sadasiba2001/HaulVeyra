from collections.abc import Iterator
from contextlib import contextmanager
from unittest.mock import Mock, patch
from uuid import uuid4

from django.core.cache.backends.locmem import LocMemCache

from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.routing.entities import Route
from src.apps.routing.interfaces.routing_provider import RoutingProvider
from src.apps.routing.services.routing_service import RoutingService
from src.apps.routing.tests.factories import create_provider_routes
from src.apps.trip_planning.services.trip_planning_service import TripPlanningService
from src.apps.weather.services.forecast_cache import ForecastCache
from src.apps.weather.services.forecast_loader import BatchLimits, ForecastLoader
from src.apps.weather.services.weather_service import WeatherService
from src.apps.weather.tests.factories import HOUR_COUNT, FakeWeatherProvider
from src.common.clients import Quota, QuotaLimiter
from src.common.concurrency_limiter import ConcurrencyLimiter

CALM_WEATHER = {
    'wind_speed_mph': (5.0,) * HOUR_COUNT,
    'rain_in': (0.0,) * HOUR_COUNT,
    'showers_in': (0.0,) * HOUR_COUNT,
    'snowfall_in': (0.0,) * HOUR_COUNT,
}


def create_routing_provider(*routes: Route) -> Mock:
    provider = Mock(spec=RoutingProvider)
    provider.find_routes.return_value = create_provider_routes(*routes)
    return provider


def create_weather_service(
    weather_provider: FakeWeatherProvider,
    locations_per_minute: int = 600,
    quota_limiter: QuotaLimiter | None = None,
) -> WeatherService:
    loader = ForecastLoader(
        weather_provider,
        ForecastCache(LocMemCache(uuid4().hex, {}), 60),
        quota_limiter or QuotaLimiter((Quota(locations_per_minute, 60),)),
        BatchLimits(max_batch_size=500, max_concurrent_requests=2, max_quota_wait_seconds=0),
    )
    return WeatherService(weather_provider, loader)


def create_trip_planning_service(
    routing_provider: Mock,
    weather_provider: FakeWeatherProvider,
    *,
    locations_per_minute: int = 600,
    timeout_seconds: float = 60,
    max_concurrent_requests: int = 4,
    weather_service: WeatherService | None = None,
) -> TripPlanningService:
    return TripPlanningService(
        RoutingService(routing_provider, None),
        weather_service or create_weather_service(weather_provider, locations_per_minute),
        RiskEngine(),
        ConcurrencyLimiter(max_concurrent_requests),
        timeout_seconds,
    )


@contextmanager
def use_trip_planning_service(service: TripPlanningService) -> Iterator[None]:
    with patch(
        'src.apps.trip_planning.controllers.trip_plan_controller.get_trip_planning_service',
        return_value=service,
    ):
        yield
