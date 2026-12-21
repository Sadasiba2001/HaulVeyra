from collections.abc import Mapping
from typing import Any

from src.apps.geocoding.entities import (
    Location,
    LocationQuery,
    LocationSearchResult,
    LocationType,
)
from src.apps.geocoding.providers.location_types import infer_place_type
from src.common.attribution import OPENSTREETMAP_ATTRIBUTION, Attribution
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError
from src.common.geography.polyline import Coordinate

PHOTON_ATTRIBUTION = Attribution('Search by Photon', 'https://photon.komoot.io/')
RESULT_TYPES = {
    'city': LocationType.CITY,
    'county': LocationType.DISTRICT,
    'district': LocationType.AREA,
    'locality': LocationType.AREA,
    'state': LocationType.STATE,
    'street': LocationType.STREET,
}
MAP_FEATURE_TYPES = {
    ('aeroway', 'aerodrome'): LocationType.AIRPORT,
    ('building', 'industrial'): LocationType.INDUSTRIAL,
    ('building', 'warehouse'): LocationType.INDUSTRIAL,
    ('landuse', 'industrial'): LocationType.INDUSTRIAL,
    ('place', 'postcode'): LocationType.POSTCODE,
    ('railway', 'station'): LocationType.STATION,
}


class PhotonProvider:
    def __init__(self, http_client: HttpClient, search_url: str, reverse_url: str) -> None:
        self._http_client = http_client
        self._search_url = search_url
        self._reverse_url = reverse_url

    def suggest_locations(self, query: LocationQuery) -> LocationSearchResult:
        parameters: dict[str, Any] = {
            'q': query.text,
            'limit': query.limit,
            'countrycode': list(query.country_codes),
        }
        if query.near:
            parameters['lat'], parameters['lon'] = query.near
        return self._request_locations(self._search_url, parameters)

    def find_nearest_location(self, coordinate: Coordinate) -> LocationSearchResult:
        latitude, longitude = coordinate
        return self._request_locations(
            self._reverse_url, {'lat': latitude, 'lon': longitude, 'limit': 1}
        )

    def _request_locations(self, url: str, parameters: dict[str, Any]) -> LocationSearchResult:
        payload = self._http_client.get_json(url, params={**parameters, 'lang': 'en'})
        try:
            locations = tuple(normalize_feature(feature) for feature in payload['features'])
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
        district=properties.get('county'),
        postcode=properties.get('postcode'),
        country_code=properties.get('countrycode'),
        type=get_location_type(properties),
        house_number=properties.get('housenumber'),
    )


def get_location_type(properties: Mapping[str, Any]) -> LocationType:
    map_feature = (properties.get('osm_key'), properties.get('osm_value'))
    known_type = MAP_FEATURE_TYPES.get(map_feature) or RESULT_TYPES.get(properties.get('type'))
    if known_type:
        return known_type
    name = properties.get('name')
    return infer_place_type(name) if name else LocationType.ADDRESS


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
