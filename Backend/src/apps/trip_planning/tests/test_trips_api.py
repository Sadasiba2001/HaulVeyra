import gzip
import json
from datetime import UTC, datetime
from typing import Any
from unittest.mock import patch

from rest_framework import status

from src.apps.routing.tests.factories import create_line, create_route
from src.apps.trip_planning.tests.factories import (
    CALM_WEATHER,
    create_routing_provider,
    create_trip_planning_service,
    use_trip_planning_service,
)
from src.apps.weather.tests.factories import FakeWeatherProvider
from src.common.exceptions import ExternalServiceTimeoutError, ExternalServiceUnavailableError
from src.common.tests.api_test_case import ApiTestCase

URL = '/api/v1/trips/plan/'
PAYLOAD = {
    'origin': {'latitude': 41.8781, 'longitude': -87.6298},
    'destination': {'latitude': 39.7392, 'longitude': -104.9903},
    'departure_time': '2026-01-31T08:00:00-06:00',
    'cargo_weight_lb': 40_000,
}


class TripsApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        patcher = patch(
            'django.utils.timezone.now', return_value=datetime(2026, 1, 30, tzinfo=UTC)
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.routing_provider = create_routing_provider(
            create_route(create_line(40)), create_route(create_line(41))
        )

    def post(self, payload: Any, weather_provider: FakeWeatherProvider | None = None) -> Any:
        service = create_trip_planning_service(
            self.routing_provider, weather_provider or FakeWeatherProvider(**CALM_WEATHER)
        )
        with use_trip_planning_service(service):
            return self.client.post(URL, payload, content_type='application/json')

    def test_returns_complete_trip_analysis(self) -> None:
        response = self.post(PAYLOAD)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.json()
        self.assertTrue(body['success'])
        data = body['data']
        self.assertEqual(data['trip']['origin'], PAYLOAD['origin'])
        self.assertEqual(data['trip']['departure_time'], '2026-01-31T14:00:00Z')
        self.assertEqual(data['trip']['checkpoint_interval_miles'], 25)
        self.assertEqual(data['trip']['truck']['cargo_weight_lb'], 40_000)
        self.assertEqual(data['recommendation']['route_id'], 'route-1')
        self.assertEqual(data['recommendation']['outcome'], 'recommended')
        self.assertIs(data['recommendation']['is_provisional'], False)
        self.assertEqual(data['analysis_status'], 'complete')
        self.assertEqual(
            data['forecast_freshness']['newest_retrieved_at'], '2026-01-30T12:00:00Z'
        )
        self.assertEqual(data['failed_routes'], [])
        self.assertEqual(len(data['attributions']), 2)

        route = data['routes'][0]
        self.assertEqual(route['id'], 'route-1')
        self.assertEqual(route['rank'], 1)
        self.assertIs(route['is_recommended'], True)
        self.assertEqual(route['geometry']['precision'], 5)
        self.assertEqual(route['risk_summary']['overall_risk'], 'low')
        self.assertEqual(route['risk_summary']['weather_completeness_percent'], 100)
        self.assertEqual(len(route['risk_summary']['risk_distribution']), 6)

        checkpoint = route['checkpoints'][1]
        self.assertEqual(checkpoint['id'], 'route-1-checkpoint-2')
        self.assertEqual(checkpoint['distance_miles'], 25)
        self.assertEqual(checkpoint['arrival_time'], '2026-01-31T14:30:00Z')
        self.assertEqual(checkpoint['timing_method'], 'estimated')
        self.assertEqual(checkpoint['weather']['status'], 'available')
        self.assertEqual(checkpoint['weather']['wind_forecast_time'], '2026-01-31T15:00:00Z')
        self.assertEqual(checkpoint['risk']['overall_risk'], 'low')
        self.assertEqual(checkpoint['risk']['cargo_weight_category'], 'over_30000_lb')
        self.assertEqual(
            [hazard['hazard'] for hazard in checkpoint['risk']['hazards']],
            ['wind', 'rain', 'snow'],
        )

    def test_returns_unknown_risk_when_weather_is_unavailable(self) -> None:
        response = self.post(
            PAYLOAD, FakeWeatherProvider(failures=[ExternalServiceUnavailableError()] * 2)
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()['data']
        self.assertIsNone(data['recommendation']['route_id'])
        self.assertEqual(data['analysis_status'], 'partial')
        self.assertIsNone(data['forecast_freshness'])
        self.assertEqual(
            data['routes'][0]['risk_summary']['exclusion_reasons'],
            [
                {
                    'code': 'provider_unavailable',
                    'message': 'Weather is incomplete: the weather provider did not return '
                    'a usable response.',
                    'checkpoint_count': 5,
                }
            ],
        )
        checkpoint = data['routes'][0]['checkpoints'][0]
        self.assertEqual(checkpoint['risk']['overall_risk'], 'unknown')
        self.assertEqual(checkpoint['weather']['issue'], 'provider_unavailable')
        self.assertIsNone(checkpoint['weather']['wind_speed_mph'])

    def test_accepts_supported_intervals_only(self) -> None:
        for interval in (10, 25, 50):
            with self.subTest(interval=interval):
                response = self.post(PAYLOAD | {'checkpoint_interval_miles': interval})
                self.assertEqual(
                    response.json()['data']['trip']['checkpoint_interval_miles'], interval
                )
        for interval in (0, 15, -25, None, 'all'):
            with self.subTest(interval=interval):
                response = self.post(PAYLOAD | {'checkpoint_interval_miles': interval})
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()['errors']), ['checkpoint_interval_miles'])

    def test_compresses_response_only_when_accepted(self) -> None:
        plain = self.post(PAYLOAD)
        service = create_trip_planning_service(
            self.routing_provider, FakeWeatherProvider(**CALM_WEATHER)
        )
        with use_trip_planning_service(service):
            compressed = self.client.post(
                URL,
                PAYLOAD,
                content_type='application/json',
                headers={'Accept-Encoding': 'gzip'},
            )

        self.assertFalse(plain.has_header('Content-Encoding'))
        self.assertEqual(compressed['Content-Encoding'], 'gzip')
        self.assertIn('Accept-Encoding', compressed['Vary'])
        self.assertLess(len(compressed.content), len(plain.content) / 3)
        plain_data = plain.json()['data']
        compressed_data = json.loads(gzip.decompress(compressed.content))['data']
        self.assertEqual(compressed_data['routes'], plain_data['routes'])

    def test_reuses_route_request_validation(self) -> None:
        cases = (
            ('origin', {'origin': {'latitude': 51.5, 'longitude': -0.12}}),
            ('destination', {'destination': PAYLOAD['origin']}),
            ('departure_time', {'departure_time': '2026-01-31T08:00:00'}),
            ('departure_time', {'departure_time': '2026-02-10T08:00:00Z'}),
            ('cargo_weight_lb', {'cargo_weight_lb': 100_001}),
        )

        for invalid_field, overrides in cases:
            with self.subTest(overrides=overrides):
                response = self.post(PAYLOAD | overrides)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()['errors']), [invalid_field])
        self.routing_provider.find_routes.assert_not_called()

    def test_reports_routing_failure(self) -> None:
        self.routing_provider.find_routes.side_effect = ExternalServiceTimeoutError()

        response = self.post(PAYLOAD)

        self.assertEqual(response.status_code, status.HTTP_504_GATEWAY_TIMEOUT)
        self.assertEqual(response.json()['errors'], {'code': 'external_service_timeout'})
