from typing import Any
from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.geocoding.entities import LocationQuery, LocationType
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
    'result_type': 'city',
    'timezone': {'name': 'America/Chicago'},
    'place_id': 'internal-id',
}
CHICAGO_QUERY = LocationQuery('Chicago', 5, ('US', 'IN'))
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
        self.provider = GeoapifyProvider(
            self.http_client,
            'https://geo.example.com/autocomplete',
            'https://geo.example.com/search',
            'https://geo.example.com/reverse',
            'test-key',
        )

    def test_requests_locations_in_the_given_countries(self) -> None:
        self.http_client.get_json.return_value = {'results': []}
        near_query = LocationQuery('Chicago', 5, ('IN',), (20.2961, 85.8245))
        cases = (
            (self.provider.suggest_locations, 'autocomplete', CHICAGO_QUERY, 'us,in', {}),
            (
                self.provider.search_locations,
                'search',
                near_query,
                'in',
                {'bias': 'proximity:85.8245,20.2961'},
            ),
        )

        for request_locations, path, query, countries, bias in cases:
            with self.subTest(path=path):
                self.assertEqual(request_locations(query).locations, ())
                self.http_client.get_json.assert_called_with(
                    f'https://geo.example.com/{path}',
                    params={
                        'text': 'Chicago',
                        'limit': 5,
                        'filter': f'countrycode:{countries}',
                        **bias,
                        'format': 'json',
                        'lang': 'en',
                        'apiKey': 'test-key',
                    },
                )

    def test_finds_the_nearest_location(self) -> None:
        self.http_client.get_json.return_value = {'results': [GEOAPIFY_CHICAGO]}

        result = self.provider.find_nearest_location((41.8755616, -87.6244212))

        self.assertEqual(result.locations, (create_location(),))
        self.assertEqual(
            self.http_client.get_json.call_args.args, ('https://geo.example.com/reverse',)
        )
        parameters = self.http_client.get_json.call_args.kwargs['params']
        self.assertEqual((parameters['lat'], parameters['lon']), (41.8755616, -87.6244212))

    def test_shows_full_state_names_outside_the_united_states(self) -> None:
        self.http_client.get_json.return_value = {
            'results': [
                {
                    'name': 'Puri',
                    'formatted': 'Puri - 752001, OR, India',
                    'lat': 19.8,
                    'lon': 85.8,
                    'state': 'Odisha',
                    'state_code': 'OR',
                    'county': 'Puri',
                    'postcode': '752001',
                    'country_code': 'in',
                }
            ]
        }

        location = self.provider.suggest_locations(CHICAGO_QUERY).locations[0]

        self.assertEqual(location.formatted_address, 'Puri - 752001, Odisha, India')
        self.assertEqual(
            (location.district, location.postcode, location.country_code),
            ('Puri', '752001', 'IN'),
        )

    def test_keeps_only_confirmed_house_numbers(self) -> None:
        cases = (
            ({'confidence': 1, 'confidence_building_level': 1}, '233'),
            ({'confidence': 0.5, 'confidence_building_level': 0}, None),
            ({'confidence': 0.24}, None),
            ({'confidence': 0.9}, '233'),
            ({}, None),
        )

        for rank, house_number in cases:
            with self.subTest(rank=rank):
                self.http_client.get_json.return_value = {
                    'results': [{**GEOAPIFY_CHICAGO, 'housenumber': '233', 'rank': rank}]
                }
                location = self.provider.suggest_locations(CHICAGO_QUERY).locations[0]
                self.assertEqual(location.house_number, house_number)

    def test_recognizes_location_types(self) -> None:
        cases = (
            ({'result_type': 'county'}, LocationType.DISTRICT),
            ({'result_type': 'building'}, LocationType.ADDRESS),
            ({'category': 'building.warehouse'}, LocationType.INDUSTRIAL),
            ({'category': 'public_transport.train'}, LocationType.STATION),
            ({'category': 'service.police', 'name': 'Railway Station Police'}, LocationType.PLACE),
            ({'name': 'Biju Patnaik International Airport'}, LocationType.AIRPORT),
            ({'name': 'Cuttack Railway Station'}, LocationType.STATION),
            ({'name': 'Food Corporation Godown'}, LocationType.INDUSTRIAL),
            ({'name': 'Jagannath Temple'}, LocationType.PLACE),
        )

        for details, location_type in cases:
            with self.subTest(details=details):
                self.http_client.get_json.return_value = {
                    'results': [{'formatted': 'India', 'lat': 20, 'lon': 85, **details}]
                }
                location = self.provider.suggest_locations(CHICAGO_QUERY).locations[0]
                self.assertIs(location.type, location_type)

    def test_normalizes_results(self) -> None:
        self.http_client.get_json.return_value = {'results': [GEOAPIFY_CHICAGO]}

        result = self.provider.suggest_locations(CHICAGO_QUERY)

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

        location = self.provider.suggest_locations(CHICAGO_QUERY).locations[0]

        for field in ('name', 'city', 'state', 'country', 'timezone'):
            with self.subTest(field=field):
                self.assertIsNone(getattr(location, field))

    def test_rejects_malformed_payload(self) -> None:
        for payload in MALFORMED_PAYLOADS:
            with self.subTest(payload=payload):
                self.http_client.get_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.suggest_locations(CHICAGO_QUERY)


class PhotonProviderTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        self.provider = PhotonProvider(
            self.http_client,
            'https://photon.example.com/api',
            'https://photon.example.com/reverse',
        )

    def search(self, *features: dict[str, Any]) -> Any:
        self.http_client.get_json.return_value = {'features': list(features)}
        return self.provider.suggest_locations(CHICAGO_QUERY)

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
            {'q': 'Chicago', 'limit': 5, 'countrycode': ['US', 'IN'], 'lang': 'en'},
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
        self.assertEqual(location.house_number, '10')
        self.assertIsNone(location.state)

    def test_finds_the_nearest_location(self) -> None:
        self.http_client.get_json.return_value = {
            'features': [create_photon_feature(name='Union Station', osm_key='railway')]
        }

        location = self.provider.find_nearest_location((41.88, -87.62)).locations[0]

        self.assertEqual(location.name, 'Union Station')
        self.http_client.get_json.assert_called_once_with(
            'https://photon.example.com/reverse',
            params={'lat': 41.88, 'lon': -87.62, 'limit': 1, 'lang': 'en'},
        )

    def test_recognizes_location_types(self) -> None:
        cases = (
            ({'osm_key': 'railway', 'osm_value': 'station'}, LocationType.STATION),
            ({'osm_key': 'landuse', 'osm_value': 'industrial'}, LocationType.INDUSTRIAL),
            ({'type': 'county'}, LocationType.DISTRICT),
            ({'street': 'Main Street', 'type': 'house'}, LocationType.ADDRESS),
            ({'name': 'Union Station', 'type': 'house'}, LocationType.PLACE),
        )

        for properties, location_type in cases:
            with self.subTest(properties=properties):
                location = self.search(create_photon_feature(**properties)).locations[0]
                self.assertIs(location.type, location_type)

    def test_rejects_malformed_payload(self) -> None:
        for payload in MALFORMED_PAYLOADS:
            with self.subTest(payload=payload):
                self.http_client.get_json.return_value = payload
                with self.assertRaises(ExternalServiceError):
                    self.provider.suggest_locations(CHICAGO_QUERY)
