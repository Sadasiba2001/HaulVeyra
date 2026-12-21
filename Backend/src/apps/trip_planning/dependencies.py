from functools import lru_cache

from config.env_config import get_environment_settings
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.routing.dependencies import get_routing_service
from src.apps.trip_planning.services.trip_planning_service import TripPlanningService
from src.apps.trip_planning.services.weather_timeline_service import WeatherTimelineService
from src.apps.weather.dependencies import get_weather_service
from src.common.concurrency_limiter import ConcurrencyLimiter


@lru_cache(maxsize=1)
def get_trip_planning_service() -> TripPlanningService:
    environment = get_environment_settings()
    return TripPlanningService(
        routing_service=get_routing_service(),
        weather_service=get_weather_service(),
        risk_engine=RiskEngine(),
        concurrency_limiter=ConcurrencyLimiter(
            environment.trip_planning_max_concurrent_requests
        ),
        timeout_seconds=environment.trip_planning_timeout_seconds,
    )


@lru_cache(maxsize=1)
def get_weather_timeline_service() -> WeatherTimelineService:
    return WeatherTimelineService(
        weather_service=get_weather_service(),
        risk_engine=RiskEngine(),
        timeout_seconds=get_environment_settings().trip_planning_timeout_seconds,
    )
