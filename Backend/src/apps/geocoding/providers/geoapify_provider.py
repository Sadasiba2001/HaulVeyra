from collections.abc import Mapping
from typing import Any

from src.apps.geocoding.entities import Location, LocationSearchResult
from src.common.attribution import OPENSTREETMAP_ATTRIBUTION, Attribution
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError

GEOAPIFY_ATTRIBUTION = Attribution('Powered by Geoapify', 'https://www.geoapify.com/')


class GeoapifyProvider:
    def __init__(self, http_client: HttpClient, autocomplete_url: str, api_key: str) -> None:
        self._http_client = http_client
        self._autocomplete_url = autocomplete_url
        self._api_key = api_key

    def search_locations(self, query: str, limit: int) -> LocationSearchResult:
        payload = self._http_client.get_json(
            self._autocomplete_url,
            params={
                'text': query,
                'limit': limit,
                'filter': 'countrycode:us',
                'format': 'json',
                'lang': 'en',
                'apiKey': self._api_key,
            },
        )
        try:
            locations = tuple(
                normalize_result(result)
                for result in payload['results']
                if result.get('country_code') == 'us'
            )
        except (AttributeError, KeyError, TypeError, ValueError):
            raise ExternalServiceError() from None
        return LocationSearchResult(
            provider='geoapify',
            locations=locations,
            attributions=(GEOAPIFY_ATTRIBUTION, OPENSTREETMAP_ATTRIBUTION),
        )


def normalize_result(result: Mapping[str, Any]) -> Location:
    return Location(
        name=result.get('name') or result.get('address_line1'),
        formatted_address=result['formatted'],
        latitude=float(result['lat']),
        longitude=float(result['lon']),
        city=result.get('city'),
        state=result.get('state'),
        country=result.get('country'),
        timezone=(result.get('timezone') or {}).get('name'),
    )
