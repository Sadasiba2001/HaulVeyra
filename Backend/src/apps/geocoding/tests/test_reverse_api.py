from unittest.mock import Mock, patch

from rest_framework import status

from src.apps.geocoding.entities import NearestAddress, ReverseGeocodingResult
from src.apps.geocoding.exceptions import LocationOutsideSupportedAreaError
from src.apps.geocoding.services.geocoding_service import GeocodingService
from src.apps.geocoding.tests.factories import create_location
from src.common.exceptions import ExternalServiceTimeoutError
from src.common.tests.api_test_case import ApiTestCase

URL = '/api/v1/geocoding/reverse/'
POINT = {'latitude': 41.8755616, 'longitude': -87.6244212}


class ReverseGeocodingApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.service = Mock(spec=GeocodingService)
        patcher = patch(
            'src.apps.geocoding.controllers.reverse_geocoding_controller.get_geocoding_service',
            return_value=self.service,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_returns_the_selected_point_and_its_nearest_address(self) -> None:
        self.service.find_location.return_value = ReverseGeocodingResult(
            'geoapify',
            create_location(district='Cook County', postcode='60604'),
            NearestAddress(41.876, -87.624, 52.2),
            (),
        )

        response = self.client.get(URL, POINT)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json()['data'],
            {
                'provider': 'geoapify',
                'location': {
                    'name': 'Chicago',
                    'formatted_address': 'Chicago, IL, United States of America',
                    **POINT,
                    'city': 'Chicago',
                    'district': 'Cook County',
                    'state': 'Illinois',
                    'postcode': '60604',
                    'country': 'United States',
                    'country_code': 'US',
                    'timezone': 'America/Chicago',
                    'type': 'city',
                },
                'nearest_address': {
                    'latitude': 41.876,
                    'longitude': -87.624,
                    'distance_meters': 52.2,
                },
                'attributions': [],
            },
        )
        self.service.find_location.assert_called_once_with((41.8755616, -87.6244212))

    def test_validates_coordinates(self) -> None:
        cases = (
            ({'longitude': 85}, 'latitude'),
            ({'latitude': 20}, 'longitude'),
            ({'latitude': 91, 'longitude': 85}, 'latitude'),
            ({'latitude': 20, 'longitude': 181}, 'longitude'),
            ({'latitude': 'nan', 'longitude': 85}, 'latitude'),
            ({'latitude': 'north', 'longitude': 85}, 'latitude'),
        )

        for parameters, invalid_field in cases:
            with self.subTest(parameters=parameters):
                response = self.client.get(URL, parameters)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()['errors']), [invalid_field])
        self.service.find_location.assert_not_called()

    def test_reports_service_errors(self) -> None:
        cases = (
            (LocationOutsideSupportedAreaError(), 400, 'location_outside_supported_area'),
            (ExternalServiceTimeoutError(), 504, 'external_service_timeout'),
        )

        for error, status_code, code in cases:
            with self.subTest(code=code):
                self.service.find_location.side_effect = error
                response = self.client.get(URL, POINT)
                self.assertEqual(response.status_code, status_code)
                self.assertEqual(response.json()['errors'], {'code': code})
