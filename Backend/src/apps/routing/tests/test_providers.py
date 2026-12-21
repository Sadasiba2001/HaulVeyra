from copy import deepcopy
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.routing.entities import RouteTimingPoint, ShapingArea
from src.apps.routing.exceptions import LocationNotRoutableError, RouteNotFoundError
from src.apps.routing.providers.tomtom_provider import TomTomProvider
from src.apps.routing.providers.valhalla_provider import ValhallaProvider
from src.apps.routing.tests.factories import (
    DEPARTURE_TIME,
    ENCODED_POLYLINE,
    create_route_request,
)
from src.common.attribution import Attribution
from src.common.clients import HttpClient, UpstreamRequestRejectedError
from src.common.exceptions import ExternalServiceError

TOMTOM_PAYLOAD = {
    'routes': [
        {
            'summary': {
                'lengthInMeters': 1000,
                'travelTimeInSeconds': 60,
                'departureTime': '2026-01-31T08:00:00-06:00',
                'arrivalTime': '2026-01-31T07:01:00-07:00',
            },
            'legs': [{'encodedPolyline': ENCODED_POLYLINE, 'encodedPolylinePrecision': 5}],
            'progress': [
                {'pointIndex': 0, 'distanceInMeters': 0, 'travelTimeInSeconds': 0},
                {'pointIndex': 2, 'distanceInMeters': 1000, 'travelTimeInSeconds': 60},
            ],
            'sections': [
                {'sectionType': 'COUNTRY', 'countryCode': 'USA'},
                {'sectionType': 'TRAVEL_MODE', 'travelMode': 'truck'},
            ],
        }
    ]
}
VALHALLA_PAYLOAD = {
    'routes': [
        {
            'geometry': ENCODED_POLYLINE,
            'distance': 1000.5,
            'duration': 60.5,
            'legs': [
                {
                    'admins': [{'iso_3166_1_alpha3': 'USA'}, {'iso_3166_1_alpha3': 'CAN'}],
                    'steps': [
                        {
                            'geometry': '_p~iF~ps|U_ulLnnqC',
                            'distance': 400.5,
                            'duration': 20.5,
                        },
                        {
                            'geometry': '_flwFn`faV_mqNvxq`@',
                            'distance': 600,
                            'duration': 40,
                        },
                        {'geometry': '_p~iF~ps|U??', 'distance': 0, 'duration': 0},
                    ],
                }
            ],
        }
    ]
}


def create_malformed_payloads(valid_payload: Any, required_field: str) -> dict[str, Any]:
    without_field = deepcopy(valid_payload)
    del without_field['routes'][0][required_field]
    without_legs = deepcopy(valid_payload)
    without_legs['routes'][0]['legs'] = []
    return {
        'null': None,
        'list': [],
        'missing routes': {},
        'missing field': without_field,
        'missing legs': without_legs,
    }


class TomTomProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.http_client.get_json.return_value = TOMTOM_PAYLOAD
        self.provider = TomTomProvider(
            self.http_client,
            'https://routes.example.com/',
            'test-key',
            lambda: Attribution('© TomTom', 'https://www.tomtom.com/'),
        )

    def test_requests_truck_routes(self) -> None:
        self.provider.find_routes(create_route_request(), 3)

        self.http_client.get_json.assert_called_once_with(
            'https://routes.example.com/41.878100,-87.629800:39.739200,-104.990300/json',
            params={
                'key': 'test-key',
                'maxAlternatives': 2,
                'departAt': '2026-01-31T14:00:00Z',
                'traffic': 'true',
                'avoid': 'borderCrossings',
                'sectionType': ['country', 'travelMode'],
                'routeRepresentation': 'encodedPolyline',
                'extendedRouteRepresentation': ['travelTime', 'distance'],
                'travelMode': 'truck',
                'vehicleCommercial': 'true',
                'vehicleWeight': 34020,
                'vehicleAxleWeight': 9072,
                'vehicleNumberOfAxles': 5,
                'vehicleHeight': 4.11,
                'vehicleWidth': 2.59,
                'vehicleLength': 21.49,
            },
        )

    def test_requests_route_through_an_area(self) -> None:
        result = self.provider.find_route_through(
            create_route_request(), ShapingArea((40.5, -95.25), 20_000)
        )

        (url,), options = self.http_client.get_json.call_args
        self.assertEqual(
            url,
            'https://routes.example.com/41.878100,-87.629800:'
            'circle(40.500000,-95.250000,20000):39.739200,-104.990300/json',
        )
        self.assertEqual(options['params']['maxAlternatives'], 0)
        self.assertEqual(options['params']['avoid'], 'borderCrossings')
        self.assertEqual(options['params']['travelMode'], 'truck')
        self.assertEqual(options['params']['vehicleWeight'], 34020)
        self.assertEqual(len(result.routes), 1)

    def test_normalizes_routes(self) -> None:
        result = self.provider.find_routes(create_route_request(), 3)

        self.assertEqual(result.provider, 'tomtom')
        self.assertEqual([attribution.text for attribution in result.attributions], ['© TomTom'])
        (route,) = result.routes
        self.assertEqual(route.distance_meters, 1000)
        self.assertEqual(route.duration_seconds, 60)
        self.assertEqual(route.departure_time, DEPARTURE_TIME)
        self.assertEqual(route.arrival_time, datetime(2026, 1, 31, 14, 1, tzinfo=UTC))
        self.assertEqual(route.geometry.encoded_polyline, ENCODED_POLYLINE)
        self.assertEqual(len(route.geometry.coordinates), 3)
        self.assertEqual(
            route.timing_points, (RouteTimingPoint(0, 0, 0), RouteTimingPoint(2, 1000, 60))
        )
        self.assertEqual(route.country_codes, {'USA'})
        self.assertFalse(route.has_unclassified_roads)

    def test_reports_roads_that_are_not_classified_for_trucks(self) -> None:
        payload = deepcopy(TOMTOM_PAYLOAD)
        payload['routes'][0]['sections'].append(
            {'sectionType': 'TRAVEL_MODE', 'travelMode': 'other'}
        )
        self.http_client.get_json.return_value = payload

        (route,) = self.provider.find_routes(create_route_request(), 3).routes

        self.assertTrue(route.has_unclassified_roads)

    def test_translates_rejected_requests(self) -> None:
        cases = (
            ({'detailedError': {'code': 'MAP_MATCHING_FAILURE'}}, LocationNotRoutableError),
            ({'detailedError': {'code': 'NO_ROUTE_FOUND'}}, RouteNotFoundError),
            ({'detailedError': {'code': 'BAD_INPUT'}}, UpstreamRequestRejectedError),
            ({'detailedError': 'text'}, UpstreamRequestRejectedError),
            (None, UpstreamRequestRejectedError),
        )

        for payload, expected_error in cases:
            with self.subTest(payload=payload):
                self.http_client.get_json.side_effect = UpstreamRequestRejectedError(400, payload)
                with self.assertRaises(expected_error):
                    self.provider.find_routes(create_route_request(), 3)

    def test_rejects_malformed_payload(self) -> None:
        for name, payload in create_malformed_payloads(TOMTOM_PAYLOAD, 'summary').items():
            with self.subTest(name=name):
                self.http_client.get_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.find_routes(create_route_request(), 3)

    def test_rejects_timing_outside_geometry(self) -> None:
        payload: Any = deepcopy(TOMTOM_PAYLOAD)
        payload['routes'][0]['progress'][-1]['pointIndex'] = 3
        self.http_client.get_json.return_value = payload

        with self.assertRaises(ExternalServiceError):
            self.provider.find_routes(create_route_request(), 3)


class ValhallaProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.http_client.post_json.return_value = VALHALLA_PAYLOAD
        self.provider = ValhallaProvider(
            self.http_client, 'https://valhalla.example.com', 'test-client'
        )

    def test_requests_truck_routes(self) -> None:
        self.provider.find_routes(create_route_request(), 3)

        options = self.http_client.post_json.call_args.kwargs
        self.assertEqual(options['headers'], {'X-Client-Id': 'test-client'})
        self.assertIs(options['is_safe_to_retry'], True)
        body = options['json_body']
        self.assertEqual(body['costing'], 'truck')
        self.assertEqual(body['alternates'], 2)
        self.assertEqual(body['locations'][0], {'lat': 41.8781, 'lon': -87.6298})
        truck = body['costing_options']['truck']
        self.assertEqual((truck['weight'], truck['axle_load']), (34.019, 9.072))
        self.assertEqual((truck['height'], truck['width'], truck['length']), (4.11, 2.59, 21.49))

    def test_normalizes_routes(self) -> None:
        result = self.provider.find_routes(create_route_request(), 3)

        self.assertEqual(result.provider, 'valhalla')
        self.assertEqual(len(result.notices), 1)
        (route,) = result.routes
        self.assertEqual(route.arrival_time, DEPARTURE_TIME + timedelta(seconds=60.5))
        self.assertEqual(
            route.timing_points,
            (
                RouteTimingPoint(0, 0, 0),
                RouteTimingPoint(1, 400.5, 20.5),
                RouteTimingPoint(2, 1000.5, 60.5),
            ),
        )
        self.assertEqual(route.country_codes, {'USA', 'CAN'})

    def test_translates_rejected_requests(self) -> None:
        cases = (
            ({'code': 'NoSegment'}, LocationNotRoutableError),
            ({'code': 'NoRoute'}, RouteNotFoundError),
            ({'code': 'DistanceExceeded'}, UpstreamRequestRejectedError),
            (None, UpstreamRequestRejectedError),
        )

        for payload, expected_error in cases:
            with self.subTest(payload=payload):
                self.http_client.post_json.side_effect = UpstreamRequestRejectedError(400, payload)
                with self.assertRaises(expected_error):
                    self.provider.find_routes(create_route_request(), 3)

    def test_rejects_malformed_payload(self) -> None:
        for name, payload in create_malformed_payloads(VALHALLA_PAYLOAD, 'distance').items():
            with self.subTest(name=name):
                self.http_client.post_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.find_routes(create_route_request(), 3)
