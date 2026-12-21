from dataclasses import dataclass

from src.common.attribution import Attribution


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


@dataclass(frozen=True, slots=True)
class LocationSearchResult:
    provider: str
    locations: tuple[Location, ...]
    attributions: tuple[Attribution, ...]
