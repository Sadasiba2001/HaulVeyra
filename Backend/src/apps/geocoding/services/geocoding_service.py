import logging
from collections.abc import Iterable
from dataclasses import replace

from src.apps.geocoding.entities import (
    Location,
    LocationQuery,
    LocationSearchResult,
    NearestAddress,
    ReverseGeocodingResult,
)
from src.apps.geocoding.exceptions import LocationOutsideSupportedAreaError
from src.apps.geocoding.interfaces.geocoding_provider import (
    GeocodingProvider,
    SearchableGeocodingProvider,
)
from src.apps.geocoding.services.location_ranking import (
    find_missing_house_number,
    has_full_match,
    label_matches,
    rank_locations,
)
from src.common.clients import call_with_fallback
from src.common.exceptions import ApplicationError
from src.common.geography.countries import Country
from src.common.geography.distance import calculate_distance_meters
from src.common.geography.polyline import Coordinate

CANDIDATE_COUNT = 10

logger = logging.getLogger(__name__)


class GeocodingService:
    def __init__(
        self,
        primary_provider: SearchableGeocodingProvider,
        fallback_provider: GeocodingProvider | None,
        countries: tuple[Country, ...],
    ) -> None:
        self._primary_provider = primary_provider
        self._fallback_provider = fallback_provider
        self._countries = countries

    def autocomplete(
        self,
        query: str,
        limit: int,
        country: str | None = None,
        near: Coordinate | None = None,
    ) -> LocationSearchResult:
        country_codes = (country,) if country else tuple(item.code for item in self._countries)
        location_query = LocationQuery(query, CANDIDATE_COUNT, country_codes, near)
        fallback_provider = self._fallback_provider
        result = call_with_fallback(
            lambda: self._find_suggestions(location_query),
            fallback_provider and (lambda: fallback_provider.suggest_locations(location_query)),
        )
        locations = self._keep_supported_locations(result.locations, country_codes)
        suggestions = label_matches(query, rank_locations(query, locations, near)[:limit])
        return replace(
            result,
            locations=suggestions,
            missing_house_number=find_missing_house_number(query, suggestions),
        )

    def find_location(self, coordinate: Coordinate) -> ReverseGeocodingResult:
        if not any(country.may_contain(coordinate) for country in self._countries):
            raise LocationOutsideSupportedAreaError()

        fallback_provider = self._fallback_provider
        result = call_with_fallback(
            lambda: self._primary_provider.find_nearest_location(coordinate),
            fallback_provider and (lambda: fallback_provider.find_nearest_location(coordinate)),
        )
        nearest = next(iter(result.locations), None)
        country = nearest and self._find_country(nearest, coordinate)
        if not nearest or not country or names_only_a_country(nearest):
            raise LocationOutsideSupportedAreaError()
        return ReverseGeocodingResult(
            provider=result.provider,
            location=place_at(coordinate, assign_country(nearest, country)),
            nearest_address=measure_nearest_address(coordinate, nearest),
            attributions=result.attributions,
        )

    def _find_suggestions(self, query: LocationQuery) -> LocationSearchResult:
        suggested = self._primary_provider.suggest_locations(query)
        if has_full_match(query.text, suggested.locations):
            return suggested
        try:
            found = self._primary_provider.search_locations(query)
        except ApplicationError as error:
            logger.info('Location search skipped reason=%s', error.code)
            return suggested
        return replace(suggested, locations=(*suggested.locations, *found.locations))

    def _keep_supported_locations(
        self, locations: Iterable[Location], country_codes: tuple[str, ...]
    ) -> tuple[Location, ...]:
        countries = {
            country.code: country for country in self._countries if country.code in country_codes
        }
        return tuple(
            assign_country(location, countries[location.country_code])
            for location in locations
            if location.formatted_address and location.country_code in countries
        )

    def _find_country(self, location: Location, coordinate: Coordinate) -> Country | None:
        return next(
            (
                country
                for country in self._countries
                if country.may_contain(coordinate)
                and (
                    location.country_code == country.code
                    or location.timezone in country.time_zones
                )
            ),
            None,
        )


def names_only_a_country(location: Location) -> bool:
    return bool(location.country) and location.formatted_address == location.country


def assign_country(location: Location, country: Country) -> Location:
    address = location.formatted_address
    if location.country and location.country_code != country.code:
        address = address.replace(location.country, country.name)
    return replace(
        location,
        formatted_address=address,
        country=country.name,
        country_code=country.code,
        timezone=location.timezone or country.only_time_zone,
    )


def place_at(coordinate: Coordinate, location: Location) -> Location:
    latitude, longitude = coordinate
    return replace(
        location,
        latitude=latitude,
        longitude=longitude,
        formatted_address=location.formatted_address or format_coordinate(coordinate),
    )


def measure_nearest_address(coordinate: Coordinate, location: Location) -> NearestAddress | None:
    if not location.formatted_address:
        return None
    return NearestAddress(
        latitude=location.latitude,
        longitude=location.longitude,
        distance_meters=round(calculate_distance_meters(coordinate, location.coordinate), 1),
    )


def format_coordinate(coordinate: Coordinate) -> str:
    latitude, longitude = coordinate
    return f'{latitude:.5f}, {longitude:.5f}'
