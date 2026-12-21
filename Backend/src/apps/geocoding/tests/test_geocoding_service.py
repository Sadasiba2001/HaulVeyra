from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.geocoding.interfaces.geocoding_provider import GeocodingProvider
from src.apps.geocoding.services.geocoding_service import GeocodingService
from src.apps.geocoding.tests.factories import create_location, create_search_result
from src.common.exceptions import ExternalServiceError, ExternalServiceUnavailableError


class GeocodingServiceTests(SimpleTestCase):
    def setUp(self) -> None:
        self.primary = Mock(spec=GeocodingProvider)
        self.fallback = Mock(spec=GeocodingProvider)
        self.service = GeocodingService(self.primary, self.fallback)

    def test_removes_duplicates_and_applies_limit(self) -> None:
        chicago = create_location()
        denver = create_location(formatted_address='Denver, CO')
        dallas = create_location(formatted_address='Dallas, TX')
        self.primary.search_locations.return_value = create_search_result(
            chicago,
            create_location(formatted_address=chicago.formatted_address.upper(), latitude=41.9),
            denver,
            dallas,
        )

        result = self.service.autocomplete('city', 2)

        self.assertEqual(result.locations, (chicago, denver))
        self.fallback.search_locations.assert_not_called()

    def test_does_not_use_fallback_for_empty_results(self) -> None:
        self.primary.search_locations.return_value = create_search_result()

        self.assertEqual(self.service.autocomplete('nowhere', 5).locations, ())
        self.fallback.search_locations.assert_not_called()

    def test_uses_fallback_when_primary_is_unavailable(self) -> None:
        self.primary.search_locations.side_effect = ExternalServiceUnavailableError()
        self.fallback.search_locations.return_value = create_search_result(
            create_location(), provider='photon'
        )

        self.assertEqual(self.service.autocomplete('Chicago', 5).provider, 'photon')
        self.fallback.search_locations.assert_called_once_with('Chicago', 5)

    def test_does_not_use_fallback_for_rejected_requests(self) -> None:
        self.primary.search_locations.side_effect = ExternalServiceError()

        with self.assertRaises(ExternalServiceError):
            self.service.autocomplete('Chicago', 5)
        self.fallback.search_locations.assert_not_called()

    def test_reports_failure_when_fallback_is_disabled(self) -> None:
        self.primary.search_locations.side_effect = ExternalServiceUnavailableError()

        with self.assertRaises(ExternalServiceUnavailableError):
            GeocodingService(self.primary, None).autocomplete('Chicago', 5)
