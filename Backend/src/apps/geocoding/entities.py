from dataclasses import dataclass
from enum import StrEnum

from src.common.attribution import Attribution
from src.common.geography.polyline import Coordinate


class LocationType(StrEnum):
    ADDRESS = 'address'
    AIRPORT = 'airport'
    AREA = 'area'
    CITY = 'city'
    DISTRICT = 'district'
    INDUSTRIAL = 'industrial'
    PLACE = 'place'
    POSTCODE = 'postcode'
    STATE = 'state'
    STATION = 'station'
    STREET = 'street'


class LocationMatch(StrEnum):
    FULL = 'full'
    PARTIAL = 'partial'


@dataclass(frozen=True, slots=True)
class Location:
    name: str | None
    formatted_address: str
    latitude: float
    longitude: float
    city: str | None
    state: str | None
    country: str | None
    timezone: str | None
    district: str | None = None
    postcode: str | None = None
    country_code: str | None = None
    type: LocationType = LocationType.PLACE
    other_names: tuple[str, ...] = ()
    importance: float = 0
    confidence: float = 0
    house_number: str | None = None
    match: LocationMatch | None = None

    @property
    def coordinate(self) -> Coordinate:
        return self.latitude, self.longitude


@dataclass(frozen=True, slots=True)
class LocationQuery:
    text: str
    limit: int
    country_codes: tuple[str, ...]
    near: Coordinate | None = None


@dataclass(frozen=True, slots=True)
class LocationSearchResult:
    provider: str
    locations: tuple[Location, ...]
    attributions: tuple[Attribution, ...]
    missing_house_number: str | None = None


@dataclass(frozen=True, slots=True)
class NearestAddress:
    latitude: float
    longitude: float
    distance_meters: float


@dataclass(frozen=True, slots=True)
class ReverseGeocodingResult:
    provider: str
    location: Location
    nearest_address: NearestAddress | None
    attributions: tuple[Attribution, ...]
