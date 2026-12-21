from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Self

from django.core.exceptions import ImproperlyConfigured
from pydantic import (
    AfterValidator,
    HttpUrl,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ENV_FILE_PATH = Path(__file__).resolve().parent.parent / '.env'


def reject_blank_secret(secret: SecretStr) -> SecretStr:
    if not secret.get_secret_value().strip():
        raise ValueError('Value must not be blank')
    return secret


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

    tomtom_app_id: RequiredSecret
    tomtom_api_key: RequiredSecret

    geocoding_api_url: HttpUrl
    geoapify_api_key: RequiredSecret

    @field_validator('allowed_hosts', mode='before')
    @classmethod
    def split_comma_separated_hosts(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [host.strip() for host in value.split(',') if host.strip()]
        return value

    @model_validator(mode='after')
    def require_allowed_hosts_outside_debug(self) -> Self:
        if not self.debug and not self.allowed_hosts:
            raise ValueError('ALLOWED_HOSTS must be set when DEBUG is disabled')
        return self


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
