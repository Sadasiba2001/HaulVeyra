from copy import deepcopy
from datetime import UTC, datetime
from typing import Any
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from src.apps.weather.entities import ForecastWindow
from src.apps.weather.providers.open_meteo_provider import OpenMeteoProvider
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError, ExternalServiceTimeoutError

URL = 'https://weather.example.com/forecast'
LOCATIONS = ((41.88, -87.63), (39.74, -104.99))
WINDOW = ForecastWindow(
    datetime(2026, 1, 31, tzinfo=UTC), datetime(2026, 2, 2, 23, tzinfo=UTC)
)
START_TIMESTAMP = int(WINDOW.start.timestamp())
LOCATION_PAYLOAD = {
    'latitude': 41.87,
    'longitude': -87.64,
    'hourly_units': {
        'time': 'unixtime',
        'wind_speed_10m': 'mp/h',
        'wind_gusts_10m': 'mp/h',
        'rain': 'inch',
        'showers': 'inch',
        'snowfall': 'inch',
    },
    'hourly': {
        'time': [START_TIMESTAMP, START_TIMESTAMP + 3600],
        'wind_speed_10m': [10.5, 12],
        'wind_gusts_10m': [20, None],
        'rain': [0.1, None],
        'showers': [0, -1],
        'snowfall': [0.5, float('nan')],
    },
}


class OpenMeteoProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.http_client.post_form.return_value = [LOCATION_PAYLOAD, LOCATION_PAYLOAD]
        self.provider = OpenMeteoProvider(self.http_client, URL)
        patcher = patch(
            'django.utils.timezone.now', return_value=datetime(2026, 1, 30, 12, tzinfo=UTC)
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_requests_explicit_units_for_all_locations(self) -> None:
        self.provider.get_forecasts(LOCATIONS, WINDOW)

        self.http_client.post_form.assert_called_once_with(
            URL,
            form={
                'latitude': '41.88,39.74',
                'longitude': '-87.63,-104.99',
                'hourly': 'wind_speed_10m,wind_gusts_10m,rain,showers,snowfall',
                'wind_speed_unit': 'mph',
                'precipitation_unit': 'inch',
                'timeformat': 'unixtime',
                'timezone': 'GMT',
                'start_hour': '2026-01-31T00:00',
                'end_hour': '2026-02-02T23:00',
            },
            is_safe_to_retry=True,
        )

    def test_limits_window_to_forecast_horizon(self) -> None:
        window = ForecastWindow(WINDOW.start, datetime(2026, 2, 20, 23, tzinfo=UTC))

        self.provider.get_forecasts(LOCATIONS, window)

        form = self.http_client.post_form.call_args.kwargs['form']
        self.assertEqual(form['end_hour'], '2026-02-14T23:00')

    def test_normalizes_forecast_and_invalid_values(self) -> None:
        forecast, _ = self.provider.get_forecasts(LOCATIONS, WINDOW)

        self.assertEqual(forecast.start_time, WINDOW.start)
        self.assertEqual(forecast.grid_location, (41.87, -87.64))
        self.assertEqual(forecast.wind_speed_mph, (10.5, 12))
        self.assertEqual(forecast.wind_gust_mph, (20, None))
        self.assertEqual(forecast.rain_in, (0.1, None))
        self.assertEqual(forecast.showers_in, (0, None))
        self.assertEqual(forecast.snowfall_in, (0.5, None))

    def test_accepts_single_location_payload(self) -> None:
        self.http_client.post_form.return_value = LOCATION_PAYLOAD

        self.assertEqual(len(self.provider.get_forecasts(LOCATIONS[:1], WINDOW)), 1)

    def test_rejects_malformed_payloads(self) -> None:
        wrong_unit: Any = deepcopy(LOCATION_PAYLOAD)
        wrong_unit['hourly_units']['snowfall'] = 'cm'
        missing_variable: Any = deepcopy(LOCATION_PAYLOAD)
        del missing_variable['hourly']['rain']
        unequal_lengths: Any = deepcopy(LOCATION_PAYLOAD)
        unequal_lengths['hourly']['rain'] = [0.1]
        gap_in_hours: Any = deepcopy(LOCATION_PAYLOAD)
        gap_in_hours['hourly']['time'][1] += 3600
        cases = {
            'null': None,
            'error': {'error': True},
            'too few locations': [LOCATION_PAYLOAD],
            'wrong unit': [wrong_unit] * 2,
            'missing variable': [missing_variable] * 2,
            'unequal lengths': [unequal_lengths] * 2,
            'gap in hours': [gap_in_hours] * 2,
        }

        for name, payload in cases.items():
            with self.subTest(name=name):
                self.http_client.post_form.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.get_forecasts(LOCATIONS, WINDOW)

    def test_reports_provider_failure(self) -> None:
        self.http_client.post_form.side_effect = ExternalServiceTimeoutError()

        with self.assertRaises(ExternalServiceTimeoutError):
            self.provider.get_forecasts(LOCATIONS, WINDOW)
