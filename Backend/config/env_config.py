from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Literal, Self

from django.core.exceptions import ImproperlyConfigured
from pydantic import (
    AfterValidator,
    HttpUrl,
    NonNegativeFloat,
    NonNegativeInt,
    PositiveFloat,
    PositiveInt,
    SecretStr,
    StringConstraints,
    ValidationError,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

from src.common.geography.countries import COUNTRIES, Country

ENV_FILE_PATH = Path(__file__).resolve().parent.parent / '.env'


def reject_blank_secret(secret: SecretStr) -> SecretStr:
    if not secret.get_secret_value().strip():
        raise ValueError('Value must not be blank')
    return secret


RateLimit = Annotated[
    str, StringConstraints(pattern=r'^[1-9][0-9]*/(second|minute|hour|day)$')
]
LogLevel = Literal['DEBUG', 'INFO', 'WARNING', 'ERROR', 'CRITICAL']
RequiredSecret = Annotated[SecretStr, AfterValidator(reject_blank_secret)]


class EnvironmentSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE_PATH,
        env_file_encoding='utf-8',
        env_ignore_empty=True,
        extra='ignore',
        frozen=True,
        hide_input_in_errors=True,
    )

    secret_key: RequiredSecret
    debug: bool = False
    allowed_hosts: Annotated[list[str], NoDecode] = []
    log_level: LogLevel = 'INFO'
    https_only: bool = False
    hsts_seconds: NonNegativeInt = 0

    supported_country_codes: Annotated[tuple[str, ...], NoDecode] = ('US', 'IN')

    http_connect_timeout_seconds: PositiveFloat = 5
    http_read_timeout_seconds: PositiveFloat = 10
    external_api_user_agent: str = 'truck-route-planner/1.0'

    tomtom_app_id: RequiredSecret
    tomtom_api_key: RequiredSecret
    tomtom_routing_api_url: HttpUrl = HttpUrl(
        'https://api.tomtom.com/routing/1/calculateRoute'
    )
    tomtom_copyright_api_url: HttpUrl = HttpUrl(
        'https://api.tomtom.com/map/2/copyrights/caption.json'
    )
    valhalla_api_url: HttpUrl = HttpUrl('https://valhalla1.openstreetmap.de/route')
    routing_fallback_enabled: bool = True
    routing_read_timeout_seconds: PositiveFloat = 30
    default_empty_truck_weight_lb: PositiveFloat = 35_000
    maximum_cargo_weight_lb: PositiveFloat = 100_000

    geocoding_api_url: HttpUrl
    geoapify_api_key: RequiredSecret
    photon_api_url: HttpUrl = HttpUrl('https://photon.komoot.io/api/')
    geocoding_fallback_enabled: bool = True

    open_meteo_api_url: HttpUrl = HttpUrl('https://api.open-meteo.com/v1/forecast')
    weather_read_timeout_seconds: PositiveFloat = 15
    weather_max_batch_size: PositiveInt = 500
    weather_max_concurrent_requests: PositiveInt = 4
    weather_locations_per_minute: PositiveInt = 600
    weather_locations_per_hour: PositiveInt = 5_000
    weather_locations_per_day: PositiveInt = 10_000
    weather_max_quota_wait_seconds: NonNegativeFloat = 5
    weather_cache_ttl_seconds: PositiveInt = 1_800

    trip_planning_timeout_seconds: PositiveFloat = 60
    trip_planning_max_concurrent_requests: PositiveInt = 4
    timeline_token_ttl_seconds: PositiveInt = 86_400

    trusted_proxy_count: NonNegativeInt = 0
    geocoding_rate_limit: RateLimit = '60/minute'
    routing_rate_limit: RateLimit = '10/minute'
    weather_timeline_rate_limit: RateLimit = '20/minute'
    trip_planning_rate_limit: RateLimit = '5/minute'
    redis_url: RequiredSecret | None = None

    @field_validator('allowed_hosts', 'supported_country_codes', mode='before')
    @classmethod
    def split_comma_separated_values(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [item.strip() for item in value.split(',') if item.strip()]
        return value

    @field_validator('supported_country_codes')
    @classmethod
    def require_known_countries(cls, values: tuple[str, ...]) -> tuple[str, ...]:
        codes = tuple(dict.fromkeys(value.upper() for value in values))
        if not codes or any(code not in COUNTRIES for code in codes):
            raise ValueError(f'Use one or more of: {", ".join(COUNTRIES)}')
        return codes

    @model_validator(mode='after')
    def require_allowed_hosts_outside_debug(self) -> Self:
        if not self.debug and not self.allowed_hosts:
            raise ValueError('ALLOWED_HOSTS must be set when DEBUG is disabled')
        return self

    @property
    def supported_countries(self) -> tuple[Country, ...]:
        return tuple(COUNTRIES[code] for code in self.supported_country_codes)


def format_validation_errors(error: ValidationError) -> str:
    messages = []
    for detail in error.errors(include_input=False, include_url=False, include_context=False):
        variable_name = '.'.join(str(part) for part in detail['loc']).upper()
        messages.append(f'{variable_name}: {detail["msg"]}' if variable_name else detail['msg'])
    return '; '.join(messages)


@lru_cache(maxsize=1)
def get_environment_settings() -> EnvironmentSettings:
    try:
        return EnvironmentSettings()
    except ValidationError as error:
        raise ImproperlyConfigured(
            f'Invalid environment configuration: {format_validation_errors(error)}'
        ) from None
