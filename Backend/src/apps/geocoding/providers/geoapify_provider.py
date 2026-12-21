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
from src.common.geography.countries import COUNTRIES
from src.common.geography.polyline import Coordinate

GEOAPIFY_ATTRIBUTION = Attribution('Powered by Geoapify', 'https://www.geoapify.com/')
HOUSE_NUMBER_MIN_CONFIDENCE = 0.5
RESULT_TYPES = {
    'building': LocationType.ADDRESS,
    'city': LocationType.CITY,
    'county': LocationType.DISTRICT,
    'district': LocationType.AREA,
    'postcode': LocationType.POSTCODE,
    'state': LocationType.STATE,
    'street': LocationType.STREET,
    'suburb': LocationType.AREA,
}
CATEGORY_TYPES = {
    'airport': LocationType.AIRPORT,
    'building.industrial': LocationType.INDUSTRIAL,
    'building.warehouse': LocationType.INDUSTRIAL,
    'production': LocationType.INDUSTRIAL,
    'public_transport': LocationType.STATION,
}


class GeoapifyProvider:
    def __init__(
        self,
        http_client: HttpClient,
        autocomplete_url: str,
        search_url: str,
        reverse_url: str,
        api_key: str,
    ) -> None:
        self._http_client = http_client
        self._autocomplete_url = autocomplete_url
        self._search_url = search_url
        self._reverse_url = reverse_url
        self._api_key = api_key

    def suggest_locations(self, query: LocationQuery) -> LocationSearchResult:
        return self._request_locations(self._autocomplete_url, build_search_parameters(query))

    def search_locations(self, query: LocationQuery) -> LocationSearchResult:
        return self._request_locations(self._search_url, build_search_parameters(query))

    def find_nearest_location(self, coordinate: Coordinate) -> LocationSearchResult:
        latitude, longitude = coordinate
        return self._request_locations(
            self._reverse_url, {'lat': latitude, 'lon': longitude, 'limit': 1}
        )

    def _request_locations(self, url: str, parameters: dict[str, Any]) -> LocationSearchResult:
        payload = self._http_client.get_json(
            url, params={**parameters, 'format': 'json', 'lang': 'en', 'apiKey': self._api_key}
        )
        try:
            locations = tuple(normalize_result(result) for result in payload['results'])
        except (AttributeError, KeyError, TypeError, ValueError):
            raise ExternalServiceError() from None
        return LocationSearchResult(
            provider='geoapify',
            locations=locations,
            attributions=(GEOAPIFY_ATTRIBUTION, OPENSTREETMAP_ATTRIBUTION),
        )


def build_search_parameters(query: LocationQuery) -> dict[str, Any]:
    parameters: dict[str, Any] = {
        'text': query.text,
        'limit': query.limit,
        'filter': f'countrycode:{",".join(query.country_codes).lower()}',
    }
    if query.near:
        latitude, longitude = query.near
        parameters['bias'] = f'proximity:{longitude},{latitude}'
    return parameters


def normalize_result(result: Mapping[str, Any]) -> Location:
    rank = result.get('rank') or {}
    name = result.get('name') or result.get('address_line1')
    return Location(
        name=name,
        formatted_address=format_address(result),
        latitude=float(result['lat']),
        longitude=float(result['lon']),
        city=result.get('city'),
        state=result.get('state'),
        country=result.get('country'),
        timezone=(result.get('timezone') or {}).get('name'),
        district=result.get('state_district') or result.get('county'),
        postcode=result.get('postcode'),
        country_code=(result.get('country_code') or '').upper() or None,
        type=get_location_type(result, name),
        other_names=tuple(map(str, (result.get('other_names') or {}).values())),
        importance=float(rank.get('importance') or 0),
        confidence=float(rank.get('confidence') or 0),
        house_number=find_confirmed_house_number(result, rank),
    )


def find_confirmed_house_number(
    result: Mapping[str, Any], rank: Mapping[str, Any]
) -> str | None:
    confidence = rank.get('confidence_building_level', rank.get('confidence'))
    if confidence is None or float(confidence) < HOUSE_NUMBER_MIN_CONFIDENCE:
        return None
    return result.get('housenumber')


def format_address(result: Mapping[str, Any]) -> str:
    address = result.get('formatted') or ''
    state, state_code = result.get('state'), result.get('state_code')
    country = COUNTRIES.get((result.get('country_code') or '').upper())
    if not state or not state_code or (country and country.uses_state_codes):
        return address
    return address.replace(f', {state_code},', f', {state},')


def get_location_type(result: Mapping[str, Any], name: str | None) -> LocationType:
    if known_type := RESULT_TYPES.get(result.get('result_type')):
        return known_type
    category = result.get('category')
    if not category:
        return infer_place_type(name)
    return next(
        (
            category_type
            for prefix, category_type in CATEGORY_TYPES.items()
            if category == prefix or category.startswith(f'{prefix}.')
        ),
        LocationType.PLACE,
    )
