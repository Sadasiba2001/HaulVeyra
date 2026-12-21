from functools import lru_cache

import httpx

from config.env_config import EnvironmentSettings, get_environment_settings
from src.apps.routing.providers.tomtom_provider import TomTomProvider
from src.apps.routing.providers.valhalla_provider import ValhallaProvider
from src.apps.routing.services.routing_service import RoutingService
from src.common.clients import HttpClient, RateLimiter, get_shared_client

TOMTOM_REQUESTS_PER_SECOND = 5
VALHALLA_REQUESTS_PER_SECOND = 1
MAX_RATE_LIMIT_WAIT_SECONDS = 2


@lru_cache(maxsize=1)
def get_routing_service() -> RoutingService:
    environment = get_environment_settings()
    return RoutingService(
        primary_provider=TomTomProvider(
            http_client=create_http_client(environment, 'tomtom', TOMTOM_REQUESTS_PER_SECOND),
            routing_url=str(environment.tomtom_routing_api_url),
            api_key=environment.tomtom_api_key.get_secret_value(),
        ),
        fallback_provider=(
            ValhallaProvider(
                http_client=create_http_client(
                    environment, 'valhalla', VALHALLA_REQUESTS_PER_SECOND
                ),
                routing_url=str(environment.valhalla_api_url),
                client_id=environment.external_api_user_agent,
            )
            if environment.routing_fallback_enabled
            else None
        ),
    )


def create_http_client(
    environment: EnvironmentSettings, service_name: str, requests_per_second: float
) -> HttpClient:
    return HttpClient(
        get_shared_client(),
        service_name,
        timeout=httpx.Timeout(
            environment.routing_read_timeout_seconds,
            connect=environment.http_connect_timeout_seconds,
        ),
        rate_limiter=RateLimiter(requests_per_second, MAX_RATE_LIMIT_WAIT_SECONDS),
    )
