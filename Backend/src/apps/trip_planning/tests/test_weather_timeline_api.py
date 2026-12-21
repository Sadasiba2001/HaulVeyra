from datetime import UTC, datetime
from typing import Any
from unittest.mock import patch

from django.core import signing
from rest_framework import status

from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.routing.tests.factories import create_line, create_route
from src.apps.trip_planning.services.timeline_token import (
    TOKEN_SALT,
    create_timeline_token,
    read_timeline_token,
)
from src.apps.trip_planning.services.weather_timeline_service import WeatherTimelineService
from src.apps.trip_planning.tests.factories import (
    CALM_WEATHER,
    create_routing_provider,
    create_trip_planning_service,
    create_weather_service,
    use_trip_planning_service,
)
from src.apps.trip_planning.tests.test_trips_api import PAYLOAD
from src.apps.trip_planning.tests.test_trips_api import URL as TRIP_URL
from src.apps.trip_planning.tests.test_weather_timeline_service import create_source
from src.apps.weather.tests.factories import FakeWeatherProvider
from src.common.tests.api_test_case import ApiTestCase

URL = '/api/v1/weather/timeline/'


class WeatherTimelineApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.provider = FakeWeatherProvider(**CALM_WEATHER)
        self.weather_service = create_weather_service(self.provider)
        patcher = patch(
            'src.apps.trip_planning.controllers.weather_timeline_controller'
            '.get_weather_timeline_service',
            return_value=WeatherTimelineService(self.weather_service, RiskEngine(), 60),
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def post(self, payload: Any) -> Any:
        return self.client.post(URL, payload, content_type='application/json')

    def test_returns_geojson_corridor(self) -> None:
        response = self.post({'timeline_token': create_timeline_token(create_source())})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()['data']
        self.assertEqual(data['trip']['departure_time'], '2026-01-31T14:00:00Z')
        self.assertEqual(data['trip']['checkpoint_interval_miles'], 25)
        self.assertEqual(len(data['hours']), 49)
        self.assertEqual(
            data['hours'][48],
            {
                'offset_hours': 48,
                'time': '2026-02-02T14:00:00Z',
                'wind_forecast_time': '2026-02-02T14:00:00Z',
                'precipitation_period_start': '2026-02-02T14:00:00Z',
                'precipitation_period_end': '2026-02-02T15:00:00Z',
                'coverage_percent': 100,
            },
        )
        self.assertEqual(data['forecast_freshness']['oldest_retrieved_at'], '2026-01-30T12:00:00Z')
        self.assertEqual(data['corridor']['type'], 'FeatureCollection')
        feature = data['corridor']['features'][0]
        self.assertEqual(feature['type'], 'Feature')
        self.assertEqual(feature['geometry'], {'type': 'Point', 'coordinates': [-90, 40]})
        properties = feature['properties']
        self.assertEqual(properties['forecast_grid_position'], [-90.02, 40.01])
        self.assertEqual(properties['route_ids'], ['route-1', 'route-2'])
        for series in (
            'wind_speed_mph',
            'wind_gust_mph',
            'rain_in_per_hour',
            'snowfall_in_per_hour',
            'risk_levels',
        ):
            with self.subTest(series=series):
                self.assertEqual(len(properties[series]), 49)

    def test_timeline_of_a_planned_trip_makes_no_weather_request(self) -> None:
        trip_service = create_trip_planning_service(
            create_routing_provider(
                create_route(create_line(40)), create_route(create_line(41))
            ),
            self.provider,
            weather_service=self.weather_service,
        )
        with (
            use_trip_planning_service(trip_service),
            patch('django.utils.timezone.now', return_value=datetime(2026, 1, 30, tzinfo=UTC)),
        ):
            for interval in (10, 25, 50):
                with self.subTest(interval=interval):
                    trip = self.client.post(
                        TRIP_URL,
                        PAYLOAD | {'checkpoint_interval_miles': interval},
                        content_type='application/json',
                    ).json()['data']
                    request_count = len(self.provider.batches)

                    data = self.post({'timeline_token': trip['timeline_token']}).json()['data']

                    self.assertEqual(len(self.provider.batches), request_count)
                    self.assertEqual(
                        {
                            checkpoint_id
                            for feature in data['corridor']['features']
                            for checkpoint_id in feature['properties']['checkpoint_ids']
                        },
                        {
                            checkpoint['id']
                            for route in trip['routes']
                            for checkpoint in route['checkpoints']
                        },
                    )

    def test_token_round_trip(self) -> None:
        source = create_source()

        self.assertEqual(read_timeline_token(create_timeline_token(source), 60), source)

    def test_rejects_untrusted_tokens(self) -> None:
        token = create_timeline_token(create_source())
        cases = {
            'tampered': ('A' if token[5] != 'A' else 'B').join((token[:5], token[6:])),
            'other purpose': signing.dumps({'routes': {}}, salt='another-salt'),
            'other key': signing.dumps({'routes': {}}, key='another-key', salt=TOKEN_SALT),
            'text': 'route-1',
        }

        for name, invalid_token in cases.items():
            with self.subTest(name=name):
                response = self.post({'timeline_token': invalid_token})
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(response.json()['errors'], {'code': 'invalid_timeline_token'})
        self.assertEqual(self.provider.batches, [])

    def test_rejects_expired_token(self) -> None:
        with patch('time.time', return_value=1_000_000_000):
            token = create_timeline_token(create_source())

        response = self.post({'timeline_token': token})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json()['errors'], {'code': 'expired_timeline_token'})

    def test_requires_token_and_ignores_client_supplied_weather(self) -> None:
        response = self.post({'route_id': 'route-9', 'risk_level': 'low'})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(list(response.json()['errors']), ['timeline_token'])

        token = create_timeline_token(create_source())
        response = self.post({'timeline_token': token, 'cargo_weight_lb': 1, 'risk_levels': []})
        self.assertEqual(response.json()['data']['trip']['cargo_weight_lb'], 20_000)
