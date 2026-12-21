from collections.abc import Mapping
from typing import Any

from src.apps.geocoding.entities import Location, LocationSearchResult
from src.common.attribution import OPENSTREETMAP_ATTRIBUTION, Attribution
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError

PHOTON_ATTRIBUTION = Attribution('Search by Photon', 'https://photon.komoot.io/')


class PhotonProvider:
    def __init__(self, http_client: HttpClient, search_url: str) -> None:
        self._http_client = http_client
        self._search_url = search_url

    def search_locations(self, query: str, limit: int) -> LocationSearchResult:
        payload = self._http_client.get_json(
            self._search_url,
            params={'q': query, 'limit': limit, 'countrycode': 'US', 'lang': 'en'},
        )
        try:
            locations = tuple(
                normalize_feature(feature)
                for feature in payload['features']
                if feature['properties'].get('countrycode') == 'US'
            )
        except (AttributeError, KeyError, TypeError, ValueError):
            raise ExternalServiceError() from None
        return LocationSearchResult(
            provider='photon',
            locations=locations,
            attributions=(PHOTON_ATTRIBUTION, OPENSTREETMAP_ATTRIBUTION),
        )


def normalize_feature(feature: Mapping[str, Any]) -> Location:
    properties = feature['properties']
    longitude, latitude = feature['geometry']['coordinates']
    street_address = format_street_address(properties)
    return Location(
        name=properties.get('name') or street_address,
        formatted_address=format_address(properties, street_address),
        latitude=float(latitude),
        longitude=float(longitude),
        city=get_city(properties),
        state=properties.get('state'),
        country=properties.get('country'),
        timezone=None,
    )


def get_city(properties: Mapping[str, Any]) -> str | None:
    if properties.get('type') == 'city':
        return properties.get('name')
    return properties.get('city')


def format_street_address(properties: Mapping[str, Any]) -> str | None:
    street = properties.get('street')
    if not street:
        return None
    return ' '.join(part for part in (properties.get('housenumber'), street) if part)


def format_address(properties: Mapping[str, Any], street_address: str | None) -> str:
    parts = (
        properties.get('name'),
        street_address,
        properties.get('city'),
        properties.get('county'),
        properties.get('state'),
        properties.get('postcode'),
        properties.get('country'),
    )
    return ', '.join(dict.fromkeys(part for part in parts if part))
