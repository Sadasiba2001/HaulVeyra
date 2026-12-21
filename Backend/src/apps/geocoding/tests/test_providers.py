from typing import Any
from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.geocoding.providers.geoapify_provider import GeoapifyProvider
from src.apps.geocoding.providers.photon_provider import PhotonProvider
from src.apps.geocoding.tests.factories import create_location
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError

GEOAPIFY_CHICAGO = {
    'name': 'Chicago',
    'formatted': 'Chicago, IL, United States of America',
    'lat': 41.8755616,
    'lon': -87.6244212,
    'city': 'Chicago',
    'state': 'Illinois',
    'country': 'United States',
    'country_code': 'us',
    'timezone': {'name': 'America/Chicago'},
    'place_id': 'internal-id',
}
MALFORMED_PAYLOADS = (
    None,
    [],
    {},
    {'results': [None], 'features': [{}]},
    {'results': 1, 'features': 1},
)


def create_photon_feature(**properties: Any) -> dict[str, Any]:
    return {
        'geometry': {'type': 'Point', 'coordinates': [-87.6244212, 41.8755616]},
        'properties': {'country': 'United States', 'countrycode': 'US', **properties},
    }


class GeoapifyProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.provider = GeoapifyProvider(self.http_client, 'https://geo.example.com', 'test-key')

    def test_requests_united_states_locations(self) -> None:
        self.http_client.get_json.return_value = {'results': []}

        result = self.provider.search_locations('Chicago', 5)

        self.assertEqual(result.locations, ())
        self.http_client.get_json.assert_called_once_with(
            'https://geo.example.com',
            params={
                'text': 'Chicago',
                'limit': 5,
                'filter': 'countrycode:us',
                'format': 'json',
                'lang': 'en',
                'apiKey': 'test-key',
            },
        )

    def test_normalizes_results(self) -> None:
        self.http_client.get_json.return_value = {'results': [GEOAPIFY_CHICAGO]}

        result = self.provider.search_locations('Chicago', 5)

        self.assertEqual(result.provider, 'geoapify')
        self.assertEqual(result.locations, (create_location(),))
        self.assertEqual(
            [attribution.text for attribution in result.attributions],
            ['Powered by Geoapify', '© OpenStreetMap contributors'],
        )

    def test_keeps_missing_details_empty(self) -> None:
        self.http_client.get_json.return_value = {
            'results': [{'formatted': 'US-6', 'lat': 40, 'lon': -90, 'country_code': 'us'}]
        }

        location = self.provider.search_locations('US-6', 5).locations[0]

        for field in ('name', 'city', 'state', 'country', 'timezone'):
            with self.subTest(field=field):
                self.assertIsNone(getattr(location, field))

    def test_excludes_locations_outside_united_states(self) -> None:
        self.http_client.get_json.return_value = {
            'results': [GEOAPIFY_CHICAGO | {'country_code': 'ca'}]
        }

        self.assertEqual(self.provider.search_locations('Chicago', 5).locations, ())

    def test_rejects_malformed_payload(self) -> None:
        for payload in MALFORMED_PAYLOADS:
            with self.subTest(payload=payload):
                self.http_client.get_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.search_locations('Chicago', 5)


class PhotonProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.provider = PhotonProvider(self.http_client, 'https://photon.example.com')

    def search(self, *features: dict[str, Any]) -> Any:
        self.http_client.get_json.return_value = {'features': list(features)}
        return self.provider.search_locations('Chicago', 5)

    def test_normalizes_city(self) -> None:
        result = self.search(create_photon_feature(name='Chicago', type='city', state='Illinois'))

        self.assertEqual(result.provider, 'photon')
        self.assertEqual(
            result.locations,
            (
                create_location(
                    formatted_address='Chicago, Illinois, United States', timezone=None
                ),
            ),
        )
        self.assertEqual(
            self.http_client.get_json.call_args.kwargs['params'],
            {'q': 'Chicago', 'limit': 5, 'countrycode': 'US', 'lang': 'en'},
        )

    def test_normalizes_street_address(self) -> None:
        location = self.search(
            create_photon_feature(
                housenumber='10',
                street='Main Street',
                city='Dallas',
                postcode='75201',
                type='house',
            )
        ).locations[0]

        self.assertEqual(location.name, '10 Main Street')
        self.assertEqual(
            location.formatted_address, '10 Main Street, Dallas, 75201, United States'
        )
        self.assertEqual(location.city, 'Dallas')
        self.assertIsNone(location.state)

    def test_excludes_locations_outside_united_states(self) -> None:
        self.assertEqual(
            self.search(create_photon_feature(name='Toronto', countrycode='CA')).locations, ()
        )

    def test_rejects_malformed_payload(self) -> None:
        for payload in MALFORMED_PAYLOADS:
            with self.subTest(payload=payload):
                self.http_client.get_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.search_locations('Chicago', 5)
