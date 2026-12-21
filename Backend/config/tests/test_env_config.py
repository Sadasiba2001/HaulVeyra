import os
import traceback
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase
from pydantic import ValidationError

from config.env_config import EnvironmentSettings, get_environment_settings

VALID_ENVIRONMENT = {
    'SECRET_KEY': 'test-secret-key',
    'DEBUG': 'False',
    'ALLOWED_HOSTS': 'localhost, example.com',
    'TOMTOM_APP_ID': 'test-tomtom-app-id',
    'TOMTOM_API_KEY': 'test-tomtom-api-key',
    'GEOCODING_API_URL': 'https://geocoding.example.com/search',
    'GEOAPIFY_API_KEY': 'test-geoapify-api-key',
}
SECRET_VARIABLES = ('SECRET_KEY', 'TOMTOM_APP_ID', 'TOMTOM_API_KEY', 'GEOAPIFY_API_KEY')
REQUIRED_VARIABLES = (*SECRET_VARIABLES, 'GEOCODING_API_URL')
BLANK_VALUES = ('', '   ', '\t\t', '\n', '\r\n', ' \t\n ')


def load_settings(**overrides: str) -> EnvironmentSettings:
    with patch.dict(os.environ, VALID_ENVIRONMENT | overrides, clear=True):
        return EnvironmentSettings(_env_file=None)


class EnvironmentSettingsTests(SimpleTestCase):
    def test_loads_valid_environment(self) -> None:
        settings = load_settings()

        self.assertFalse(settings.debug)
        self.assertEqual(settings.allowed_hosts, ['localhost', 'example.com'])
        self.assertEqual(str(settings.geocoding_api_url), VALID_ENVIRONMENT['GEOCODING_API_URL'])
        for variable in SECRET_VARIABLES:
            with self.subTest(variable=variable):
                secret = getattr(settings, variable.lower())
                self.assertEqual(secret.get_secret_value(), VALID_ENVIRONMENT[variable])

    def test_reads_supported_countries(self) -> None:
        cases = (({}, ['US', 'IN']), ({'SUPPORTED_COUNTRY_CODES': ' in , IN'}, ['IN']))

        for overrides, codes in cases:
            with self.subTest(overrides=overrides):
                countries = load_settings(**overrides).supported_countries
                self.assertEqual([country.code for country in countries], codes)

    def test_rejects_blank_required_values(self) -> None:
        for variable in REQUIRED_VARIABLES:
            for blank_value in BLANK_VALUES:
                with self.subTest(variable=variable, value=blank_value):
                    with self.assertRaises(ValidationError) as context:
                        load_settings(**{variable: blank_value})
                    self.assertEqual(
                        [error['loc'] for error in context.exception.errors()],
                        [(variable.lower(),)],
                    )

    def test_requires_allowed_hosts_when_debug_is_disabled(self) -> None:
        for blank_value in BLANK_VALUES:
            with self.subTest(value=blank_value), self.assertRaises(ValidationError):
                load_settings(ALLOWED_HOSTS=blank_value)

    def test_rejects_invalid_optional_values(self) -> None:
        invalid_values = {
            'LOG_LEVEL': 'VERBOSE',
            'HTTP_READ_TIMEOUT_SECONDS': '0',
            'ROUTING_FALLBACK_ENABLED': 'sometimes',
            'DEFAULT_EMPTY_TRUCK_WEIGHT_LB': '-1',
            'PHOTON_API_URL': 'not-a-url',
            'MAXIMUM_CARGO_WEIGHT_LB': '0',
            'WEATHER_MAX_BATCH_SIZE': '0',
            'TRIP_PLANNING_TIMEOUT_SECONDS': '-5',
            'TRIP_PLANNING_RATE_LIMIT': 'fast',
            'GEOCODING_RATE_LIMIT': '0/minute',
            'TRUSTED_PROXY_COUNT': '-1',
            'HTTPS_ONLY': 'sometimes',
            'HSTS_SECONDS': '-1',
            'SUPPORTED_COUNTRY_CODES': 'US,XX',
        }

        for variable, value in invalid_values.items():
            with self.subTest(variable=variable), self.assertRaises(ValidationError):
                load_settings(**{variable: value})

    def test_hides_secrets_in_text_representation(self) -> None:
        settings_text = repr(load_settings())

        for variable in SECRET_VARIABLES:
            with self.subTest(variable=variable):
                self.assertNotIn(VALID_ENVIRONMENT[variable], settings_text)


class GetEnvironmentSettingsTests(SimpleTestCase):
    def setUp(self) -> None:
        get_environment_settings.cache_clear()
        self.addCleanup(get_environment_settings.cache_clear)

    def test_returns_single_instance(self) -> None:
        with patch.dict(os.environ, VALID_ENVIRONMENT, clear=True):
            self.assertIs(get_environment_settings(), get_environment_settings())

    def test_reports_invalid_variables_without_exposing_values(self) -> None:
        invalid_environment = VALID_ENVIRONMENT | {
            'TOMTOM_API_KEY': '   ',
            'DEBUG': 'sensitive-debug-value',
            'GEOCODING_API_URL': 'sensitive-url-value',
        }

        with patch.dict(os.environ, invalid_environment, clear=True):
            with self.assertRaises(ImproperlyConfigured) as context:
                get_environment_settings()

        message = str(context.exception)
        error_output = ''.join(traceback.format_exception(context.exception))
        for variable in ('TOMTOM_API_KEY', 'DEBUG', 'GEOCODING_API_URL'):
            self.assertIn(variable, message)
        secret_values = [VALID_ENVIRONMENT[variable] for variable in SECRET_VARIABLES]
        for value in ('sensitive-debug-value', 'sensitive-url-value', *secret_values):
            self.assertNotIn(value, error_output)
