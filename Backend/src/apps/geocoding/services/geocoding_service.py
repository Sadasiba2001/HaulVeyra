from collections.abc import Iterable
from dataclasses import replace

from src.apps.geocoding.entities import Location, LocationSearchResult
from src.apps.geocoding.interfaces.geocoding_provider import GeocodingProvider
from src.common.clients import call_with_fallback


class GeocodingService:
    def __init__(
        self, primary_provider: GeocodingProvider, fallback_provider: GeocodingProvider | None
    ) -> None:
        self._primary_provider = primary_provider
        self._fallback_provider = fallback_provider

    def autocomplete(self, query: str, limit: int) -> LocationSearchResult:
        fallback_provider = self._fallback_provider
        result = call_with_fallback(
            lambda: self._primary_provider.search_locations(query, limit),
            fallback_provider and (lambda: fallback_provider.search_locations(query, limit)),
        )
        return replace(result, locations=remove_duplicate_locations(result.locations)[:limit])


def remove_duplicate_locations(locations: Iterable[Location]) -> tuple[Location, ...]:
    unique_locations: dict[str, Location] = {}
    for location in locations:
        unique_locations.setdefault(location.formatted_address.casefold(), location)
    return tuple(unique_locations.values())
