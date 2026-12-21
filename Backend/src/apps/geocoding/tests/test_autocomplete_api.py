from unittest.mock import Mock, patch

from rest_framework import status

from src.apps.geocoding.services.geocoding_service import GeocodingService
from src.apps.geocoding.tests.factories import create_location, create_search_result
from src.common.exceptions import ExternalServiceTimeoutError
from src.common.tests.api_test_case import ApiTestCase

URL = '/api/v1/geocoding/autocomplete/'


class AutocompleteApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.service = Mock(spec=GeocodingService)
        patcher = patch(
            'src.apps.geocoding.controllers.autocomplete_controller.get_geocoding_service',
            return_value=self.service,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_returns_normalized_locations(self) -> None:
        self.service.autocomplete.return_value = create_search_result(
            create_location(timezone=None)
        )

        response = self.client.get(URL, {'query': '  Chicago '})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json()['data'],
            {
                'provider': 'geoapify',
                'locations': [
                    {
                        'name': 'Chicago',
                        'formatted_address': 'Chicago, IL, United States of America',
                        'latitude': 41.8755616,
                        'longitude': -87.6244212,
                        'city': 'Chicago',
                        'district': None,
                        'state': 'Illinois',
                        'postcode': None,
                        'country': 'United States',
                        'country_code': 'US',
                        'timezone': None,
                        'type': 'city',
                        'match': None,
                    }
                ],
                'missing_house_number': None,
                'attributions': [
                    {
                        'text': '© OpenStreetMap contributors',
                        'url': 'https://www.openstreetmap.org/copyright',
                    }
                ],
            },
        )
        self.service.autocomplete.assert_called_once_with(
            query='Chicago', limit=5, country=None, near=None
        )

    def test_accepts_a_country_and_a_nearby_point(self) -> None:
        self.service.autocomplete.return_value = create_search_result()

        response = self.client.get(
            URL,
            {
                'query': 'Puri',
                'country': 'in',
                'near_latitude': 20.2961,
                'near_longitude': 85.8245,
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.service.autocomplete.assert_called_once_with(
            query='Puri', limit=5, country='IN', near=(20.2961, 85.8245)
        )

    def test_returns_empty_list_when_nothing_matches(self) -> None:
        self.service.autocomplete.return_value = create_search_result()

        response = self.client.get(URL, {'query': 'zzzz', 'limit': 10})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()['data']['locations'], [])

    def test_validates_query_parameters(self) -> None:
        cases = (
            ({}, 'query'),
            ({'query': ''}, 'query'),
            ({'query': 'Ch'}, 'query'),
            ({'query': '  Ch  '}, 'query'),
            ({'query': 'a' * 201}, 'query'),
            ({'query': 'Chicago', 'limit': 0}, 'limit'),
            ({'query': 'Chicago', 'limit': 11}, 'limit'),
            ({'query': 'Chicago', 'limit': 'many'}, 'limit'),
            ({'query': 'Toronto', 'country': 'CA'}, 'country'),
            ({'query': 'Puri', 'near_latitude': 20}, 'near_longitude'),
            ({'query': 'Puri', 'near_longitude': 85}, 'near_latitude'),
            ({'query': 'Puri', 'near_latitude': 91, 'near_longitude': 85}, 'near_latitude'),
        )

        for parameters, invalid_field in cases:
            with self.subTest(parameters=parameters):
                response = self.client.get(URL, parameters)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(list(response.json()['errors']), [invalid_field])
        self.service.autocomplete.assert_not_called()

    def test_reports_provider_timeout(self) -> None:
        self.service.autocomplete.side_effect = ExternalServiceTimeoutError()

        response = self.client.get(URL, {'query': 'Chicago'})

        self.assertEqual(response.status_code, status.HTTP_504_GATEWAY_TIMEOUT)
        self.assertEqual(response.json()['errors'], {'code': 'external_service_timeout'})
