from dataclasses import replace
from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.geocoding.entities import LocationMatch, LocationQuery
from src.apps.geocoding.exceptions import LocationOutsideSupportedAreaError
from src.apps.geocoding.interfaces.geocoding_provider import (
    GeocodingProvider,
    SearchableGeocodingProvider,
)
from src.apps.geocoding.services.geocoding_service import GeocodingService
from src.apps.geocoding.tests.factories import create_location, create_search_result
from src.common.exceptions import ExternalServiceError, ExternalServiceUnavailableError
from src.common.geography.countries import COUNTRIES

SUPPORTED_COUNTRIES = (COUNTRIES['US'], COUNTRIES['IN'])
BHUBANESWAR = (20.2961, 85.8245)


def create_indian_location(**overrides):
    values = {
        'name': 'Puri',
        'formatted_address': 'Puri, Odisha, India',
        'latitude': 19.8076,
        'longitude': 85.8253,
        'city': 'Puri',
        'state': 'Odisha',
        'country': 'India',
        'country_code': 'IN',
        'timezone': 'Asia/Kolkata',
    }
    return create_location(**(values | overrides))


def without_matches(locations):
    return tuple(replace(location, match=None) for location in locations)


class GeocodingServiceTestCase(SimpleTestCase):
    def setUp(self) -> None:
        self.primary = Mock(spec=SearchableGeocodingProvider)
        self.primary.search_locations.return_value = create_search_result()
        self.fallback = Mock(spec=GeocodingProvider)
        self.service = GeocodingService(self.primary, self.fallback, SUPPORTED_COUNTRIES)


class AutocompleteTests(GeocodingServiceTestCase):
    def test_removes_duplicates_and_applies_limit(self) -> None:
        chicago = create_location()
        heights = create_location(
            name='Chicago Heights', formatted_address='Chicago Heights, IL'
        )
        ridge = create_location(name='Chicago Ridge', formatted_address='Chicago Ridge, IL')
        self.primary.suggest_locations.return_value = create_search_result(
            chicago,
            create_location(formatted_address=chicago.formatted_address.upper(), latitude=41.9),
            heights,
            ridge,
        )

        result = self.service.autocomplete('Chicago', 2)

        self.assertEqual(without_matches(result.locations), (chicago, heights))
        self.primary.search_locations.assert_not_called()
        self.fallback.suggest_locations.assert_not_called()

    def test_searches_the_chosen_country_near_a_point(self) -> None:
        puri = create_indian_location()
        self.primary.suggest_locations.return_value = create_search_result(
            puri, create_location(name='Puri', formatted_address='Puri, IL')
        )

        result = self.service.autocomplete('Puri', 5, 'IN', BHUBANESWAR)

        self.assertEqual(without_matches(result.locations), (puri,))
        self.primary.suggest_locations.assert_called_once_with(
            LocationQuery('Puri', 10, ('IN',), BHUBANESWAR)
        )

    def test_searches_every_supported_country_by_default(self) -> None:
        chicago, puri = create_location(), create_indian_location()
        toronto = create_location(country_code='CA', formatted_address='Toronto, Canada')
        self.primary.suggest_locations.return_value = create_search_result(toronto, chicago, puri)

        locations = without_matches(self.service.autocomplete('Puri', 5).locations)

        self.assertCountEqual(locations, (chicago, puri))
        self.assertEqual(
            self.primary.suggest_locations.call_args.args[0].country_codes, ('US', 'IN')
        )

    def test_labels_matches_and_reports_a_missing_house_number(self) -> None:
        street = create_location(
            name='Whitehead Street', formatted_address='Whitehead Street, Key West, FL'
        )
        self.primary.suggest_locations.return_value = create_search_result(street)

        result = self.service.autocomplete('99999 Whitehead Street', 5)

        self.assertEqual(result.missing_house_number, '99999')
        self.assertEqual(result.locations, (replace(street, match=LocationMatch.PARTIAL),))

    def test_searches_further_when_no_suggestion_matches_every_word(self) -> None:
        key = create_location(
            name='Key', formatted_address='Key, AL', city='Key', state='Alabama'
        )
        key_west = create_location(
            name='Key West', formatted_address='Key West, FL', city='Key West', state='Florida'
        )
        self.primary.suggest_locations.return_value = create_search_result(key)
        self.primary.search_locations.return_value = create_search_result(key_west)

        self.assertEqual(
            without_matches(self.service.autocomplete('Key West', 5).locations), (key_west, key)
        )

    def test_keeps_suggestions_when_the_further_search_fails(self) -> None:
        chicago = create_location()
        self.primary.suggest_locations.return_value = create_search_result(chicago)
        self.primary.search_locations.side_effect = ExternalServiceUnavailableError()

        self.assertEqual(
            without_matches(self.service.autocomplete('Chicago yard', 5).locations), (chicago,)
        )

    def test_fills_in_the_time_zone_of_a_country_with_only_one(self) -> None:
        self.primary.suggest_locations.return_value = create_search_result(
            create_indian_location(timezone=None),
            create_location(name='Puri', formatted_address='Puri, IL', timezone=None),
        )

        indian, american = self.service.autocomplete('Puri', 5).locations

        self.assertEqual(indian.timezone, 'Asia/Kolkata')
        self.assertIsNone(american.timezone)

    def test_does_not_use_fallback_for_empty_results(self) -> None:
        self.primary.suggest_locations.return_value = create_search_result()

        self.assertEqual(self.service.autocomplete('nowhere', 5).locations, ())
        self.fallback.suggest_locations.assert_not_called()

    def test_uses_fallback_when_primary_is_unavailable(self) -> None:
        self.primary.suggest_locations.side_effect = ExternalServiceUnavailableError()
        self.fallback.suggest_locations.return_value = create_search_result(
            create_location(), provider='photon'
        )

        self.assertEqual(self.service.autocomplete('Chicago', 5).provider, 'photon')
        self.fallback.suggest_locations.assert_called_once()

    def test_does_not_use_fallback_for_rejected_requests(self) -> None:
        self.primary.suggest_locations.side_effect = ExternalServiceError()

        with self.assertRaises(ExternalServiceError):
            self.service.autocomplete('Chicago', 5)
        self.fallback.suggest_locations.assert_not_called()

    def test_reports_failure_when_fallback_is_disabled(self) -> None:
        self.primary.suggest_locations.side_effect = ExternalServiceUnavailableError()

        with self.assertRaises(ExternalServiceUnavailableError):
            GeocodingService(self.primary, None, SUPPORTED_COUNTRIES).autocomplete('Chicago', 5)


class FindLocationTests(GeocodingServiceTestCase):
    def test_keeps_the_selected_point_apart_from_the_nearest_address(self) -> None:
        address = create_indian_location(latitude=20.2965, longitude=85.8246)
        self.primary.find_nearest_location.return_value = create_search_result(address)

        result = self.service.find_location(BHUBANESWAR)

        latitude, longitude = BHUBANESWAR
        self.assertEqual(
            result.location, replace(address, latitude=latitude, longitude=longitude)
        )
        self.assertEqual(
            (result.nearest_address.latitude, result.nearest_address.longitude),
            (20.2965, 85.8246),
        )
        self.assertAlmostEqual(result.nearest_address.distance_meters, 45.7, delta=1)

    def test_uses_coordinates_when_there_is_no_address(self) -> None:
        self.primary.find_nearest_location.return_value = create_search_result(
            create_indian_location(name=None, formatted_address='', country=None)
        )

        result = self.service.find_location(BHUBANESWAR)

        self.assertEqual(result.location.formatted_address, '20.29610, 85.82450')
        self.assertEqual(result.location.timezone, 'Asia/Kolkata')
        self.assertIsNone(result.nearest_address)

    def test_uses_the_time_zone_when_the_provider_names_another_country(self) -> None:
        self.primary.find_nearest_location.return_value = create_search_result(
            create_indian_location(
                formatted_address='Srinagar 190010, Pakistan',
                country='Pakistan',
                country_code='PK',
            )
        )

        location = self.service.find_location((34.0837, 74.7973)).location

        self.assertEqual(location.country_code, 'IN')
        self.assertEqual(location.formatted_address, 'Srinagar 190010, India')

    def test_rejects_points_outside_supported_countries(self) -> None:
        cases = (
            ((51.5, -0.12), None),
            (
                (23.8, 90.4),
                create_indian_location(country_code='BD', timezone='Asia/Dhaka'),
            ),
            (
                (19.0, 88.0),
                create_indian_location(
                    formatted_address='', country_code=None, timezone='Etc/GMT-6'
                ),
            ),
            ((19.58, 85.91), create_indian_location(name='India', formatted_address='India')),
        )

        for coordinate, nearest in cases:
            with self.subTest(coordinate=coordinate):
                self.primary.find_nearest_location.return_value = create_search_result(
                    *filter(None, (nearest,))
                )
                with self.assertRaises(LocationOutsideSupportedAreaError):
                    self.service.find_location(coordinate)

    def test_does_not_ask_the_provider_about_a_far_away_point(self) -> None:
        with self.assertRaises(LocationOutsideSupportedAreaError):
            self.service.find_location((51.5, -0.12))
        self.primary.find_nearest_location.assert_not_called()

    def test_uses_fallback_when_primary_is_unavailable(self) -> None:
        self.primary.find_nearest_location.side_effect = ExternalServiceUnavailableError()
        self.fallback.find_nearest_location.return_value = create_search_result(
            create_indian_location(timezone=None), provider='photon'
        )

        result = self.service.find_location(BHUBANESWAR)

        self.assertEqual(result.provider, 'photon')
        self.assertEqual(result.location.timezone, 'Asia/Kolkata')
