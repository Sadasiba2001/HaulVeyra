from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import Mock, patch

from django.utils import timezone
from rest_framework import status

from src.apps.routing.entities import RoutePlan
from src.apps.routing.exceptions import RouteNotFoundError
from src.apps.routing.services.routing_service import RoutingService
from src.apps.routing.tests.factories import (
    ENCODED_POLYLINE,
    create_line,
    create_route,
    create_route_request,
)
from src.common.exceptions import ExternalServiceUnavailableError
from src.common.geography.countries import COUNTRIES
from src.common.tests.api_test_case import ApiTestCase

URL = '/api/v1/routing/routes/'
CHICAGO = {'latitude': 41.8781, 'longitude': -87.6298}
DENVER = {'latitude': 39.7392, 'longitude': -104.9903}
BHUBANESWAR = {'latitude': 20.2961, 'longitude': 85.8245}
PURI = {'latitude': 19.8076, 'longitude': 85.8253}


def create_payload(**overrides: Any) -> dict[str, Any]:
    values = {
        'origin': CHICAGO,
        'destination': DENVER,
        'departure_time': (timezone.now() + timedelta(days=1)).isoformat(),
        'cargo_weight_lb': 40_000,
    }
    return values | overrides


class RoutesApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.service = Mock(spec=RoutingService)
        self.service.plan_routes.return_value = RoutePlan(
            provider='tomtom',
            truck=create_route_request().truck,
            routes=(create_route(create_line(40)),),
            requested_route_count=3,
            explanation='Fewer routes',
            notices=('Notice',),
            attributions=(),
        )
        patcher = patch(
            'src.apps.routing.controllers.route_controller.get_routing_service',
            return_value=self.service,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def post(self, payload: Any) -> Any:
        return self.client.post(URL, payload, content_type='application/json')

    def test_returns_normalized_routes(self) -> None:
        response = self.post(create_payload())

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()['data']
        self.assertEqual(data['provider'], 'tomtom')
        self.assertEqual(data['explanation'], 'Fewer routes')
        self.assertEqual(data['truck']['cargo_weight_lb'], 40_000)
        self.assertEqual(data['truck']['empty_weight_lb'], 35_000)
        self.assertEqual(data['truck']['total_weight_lb'], 75_000)
        self.assertEqual(
            data['routes'],
            [
                {
                    'distance_miles': 100.0,
                    'duration_seconds': 7200,
                    'departure_time': '2026-01-31T14:00:00Z',
                    'arrival_time': '2026-01-31T16:00:00Z',
                    'geometry': {'encoded_polyline': ENCODED_POLYLINE, 'precision': 5},
                    'timing_points': [
                        {'point_index': 0, 'distance_miles': 0, 'elapsed_seconds': 0},
                        {'point_index': 99, 'distance_miles': 100, 'elapsed_seconds': 7200},
                    ],
                }
            ],
        )

    def test_applies_defaults_and_normalizes_departure_to_utc(self) -> None:
        now = datetime(2026, 1, 30, tzinfo=UTC)
        with patch('django.utils.timezone.now', return_value=now):
            response = self.post(create_payload(departure_time='2026-01-31T08:00:00-06:00'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.service.plan_routes.assert_called_once_with(create_route_request())

    def test_keeps_custom_truck_parameters(self) -> None:
        self.post(create_payload(empty_truck_weight_lb=30_000, truck_height_ft=12, axle_count=6))

        truck = self.service.plan_routes.call_args.args[0].truck
        self.assertEqual(
            (truck.empty_weight_lb, truck.height_ft, truck.axle_count), (30_000, 12, 6)
        )

    def test_rejects_invalid_requests(self) -> None:
        now = timezone.now()
        cases: tuple[tuple[str, dict[str, Any]], ...] = (
            ('origin', {'origin': None}),
            ('origin', {'origin': {'latitude': 91, 'longitude': -87}}),
            ('origin', {'origin': {'latitude': 'nan', 'longitude': -87}}),
            ('origin', {'origin': {'latitude': 51.5, 'longitude': -0.12}}),
            ('destination', {'destination': {'latitude': 39.7}}),
            ('destination', {'destination': CHICAGO}),
            ('destination', {'destination': BHUBANESWAR}),
            ('destination', {'origin': BHUBANESWAR, 'destination': CHICAGO}),
            ('departure_time', {'departure_time': 'tomorrow'}),
            ('departure_time', {'departure_time': '2026-01-31T08:00:00'}),
            ('departure_time', {'departure_time': (now - timedelta(hours=1)).isoformat()}),
            ('departure_time', {'departure_time': (now + timedelta(days=11)).isoformat()}),
            ('cargo_weight_lb', {'cargo_weight_lb': -1}),
            ('cargo_weight_lb', {'cargo_weight_lb': 100_001}),
            ('cargo_weight_lb', {'cargo_weight_lb': 'Infinity'}),
            ('cargo_weight_lb', {'cargo_weight_lb': None}),
            ('truck_height_ft', {'truck_height_ft': 0}),
            ('axle_count', {'axle_count': 1}),
        )

        for invalid_field, overrides in cases:
            with self.subTest(overrides=overrides):
                response = self.post(create_payload(**overrides))
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()['errors']), [invalid_field])
        self.service.plan_routes.assert_not_called()

    def test_accepts_a_trip_inside_india(self) -> None:
        response = self.post(create_payload(origin=BHUBANESWAR, destination=PURI))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        request = self.service.plan_routes.call_args.args[0]
        self.assertEqual([country.code for country in request.countries], ['IN'])

    def test_explains_trip_area_errors(self) -> None:
        cases = (
            ({'origin': BHUBANESWAR}, 'destination', 'must be in the same country'),
            (
                {'origin': {'latitude': 51.5, 'longitude': -0.12}},
                'origin',
                'United States or India',
            ),
        )

        for overrides, field, message in cases:
            with self.subTest(field=field):
                errors = self.post(create_payload(**overrides)).json()['errors']
                self.assertIn(message, str(errors[field]))

    def test_cargo_limit_is_configurable(self) -> None:
        with patch(
            'src.apps.routing.serializers.route_request_serializer.get_environment_settings',
            return_value=Mock(
                maximum_cargo_weight_lb=50_000,
                default_empty_truck_weight_lb=35_000,
                supported_countries=tuple(COUNTRIES.values()),
            ),
        ):
            accepted = self.post(create_payload(cargo_weight_lb=50_000))
            rejected = self.post(create_payload(cargo_weight_lb=50_001))

        self.assertEqual(accepted.status_code, status.HTTP_200_OK)
        self.assertEqual(list(rejected.json()['errors']), ['cargo_weight_lb'])

    def test_explains_missing_timezone(self) -> None:
        response = self.post(create_payload(departure_time='2026-01-31T08:00:00'))

        self.assertIn('UTC offset', response.json()['errors']['departure_time'][0])

    def test_reports_service_errors(self) -> None:
        cases = (
            (RouteNotFoundError(), status.HTTP_404_NOT_FOUND, 'route_not_found'),
            (
                ExternalServiceUnavailableError(),
                status.HTTP_503_SERVICE_UNAVAILABLE,
                'external_service_unavailable',
            ),
        )

        for error, status_code, code in cases:
            with self.subTest(code=code):
                self.service.plan_routes.side_effect = error
                response = self.post(create_payload())
                self.assertEqual(response.status_code, status_code)
                self.assertEqual(response.json()['errors'], {'code': code})
