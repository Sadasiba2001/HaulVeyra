from typing import Protocol

from src.apps.geocoding.entities import LocationSearchResult


class GeocodingProvider(Protocol):
    def search_locations(self, query: str, limit: int) -> LocationSearchResult: ...
