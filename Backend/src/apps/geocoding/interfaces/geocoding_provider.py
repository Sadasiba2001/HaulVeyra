from typing import Protocol

from src.apps.geocoding.entities import LocationQuery, LocationSearchResult
from src.common.geography.polyline import Coordinate


class GeocodingProvider(Protocol):
    def suggest_locations(self, query: LocationQuery) -> LocationSearchResult: ...

    def find_nearest_location(self, coordinate: Coordinate) -> LocationSearchResult: ...


class SearchableGeocodingProvider(GeocodingProvider, Protocol):
    def search_locations(self, query: LocationQuery) -> LocationSearchResult: ...
