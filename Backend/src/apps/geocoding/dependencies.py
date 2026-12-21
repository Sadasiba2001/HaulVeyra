from functools import lru_cache
from urllib.parse import urljoin

from config.env_config import EnvironmentSettings, get_environment_settings
from src.apps.geocoding.providers.geoapify_provider import GeoapifyProvider
from src.apps.geocoding.providers.photon_provider import PhotonProvider
from src.apps.geocoding.services.geocoding_service import GeocodingService
from src.common.clients import HttpClient, RateLimiter, get_shared_client

GEOAPIFY_REQUESTS_PER_SECOND = 5
PHOTON_REQUESTS_PER_SECOND = 1
MAX_RATE_LIMIT_WAIT_SECONDS = 1


@lru_cache(maxsize=1)
def get_geocoding_service() -> GeocodingService:
    environment = get_environment_settings()
    return GeocodingService(
        primary_provider=create_geoapify_provider(environment),
        fallback_provider=(
            create_photon_provider(environment)
            if environment.geocoding_fallback_enabled
            else None
        ),
        countries=environment.supported_countries,
    )


def create_geoapify_provider(environment: EnvironmentSettings) -> GeoapifyProvider:
    return GeoapifyProvider(
        http_client=HttpClient(
            get_shared_client(),
            'geoapify',
            rate_limiter=RateLimiter(GEOAPIFY_REQUESTS_PER_SECOND, MAX_RATE_LIMIT_WAIT_SECONDS),
        ),
        autocomplete_url=urljoin(str(environment.geocoding_api_url), 'autocomplete'),
        search_url=urljoin(str(environment.geocoding_api_url), 'search'),
        reverse_url=urljoin(str(environment.geocoding_api_url), 'reverse'),
        api_key=environment.geoapify_api_key.get_secret_value(),
    )


def create_photon_provider(environment: EnvironmentSettings) -> PhotonProvider:
    return PhotonProvider(
        http_client=HttpClient(
            get_shared_client(),
            'photon',
            rate_limiter=RateLimiter(PHOTON_REQUESTS_PER_SECOND, MAX_RATE_LIMIT_WAIT_SECONDS),
        ),
        search_url=str(environment.photon_api_url),
        reverse_url=urljoin(str(environment.photon_api_url), '/reverse'),
    )
