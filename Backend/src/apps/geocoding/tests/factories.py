from typing import Any

from src.apps.geocoding.entities import Location, LocationSearchResult, LocationType
from src.common.attribution import OPENSTREETMAP_ATTRIBUTION


def create_location(**overrides: Any) -> Location:
    values = {
        'name': 'Chicago',
        'formatted_address': 'Chicago, IL, United States of America',
        'latitude': 41.8755616,
        'longitude': -87.6244212,
        'city': 'Chicago',
        'state': 'Illinois',
        'country': 'United States',
        'timezone': 'America/Chicago',
        'country_code': 'US',
        'type': LocationType.CITY,
    }
    return Location(**(values | overrides))


def create_search_result(*locations: Location, provider: str = 'geoapify') -> LocationSearchResult:
    return LocationSearchResult(provider, locations, (OPENSTREETMAP_ATTRIBUTION,))
