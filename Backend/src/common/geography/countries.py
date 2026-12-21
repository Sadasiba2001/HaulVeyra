from collections.abc import Iterable
from dataclasses import dataclass

from src.common.geography.polyline import Coordinate


@dataclass(frozen=True, slots=True)
class BoundingBox:
    south: float
    west: float
    north: float
    east: float

    def contains(self, coordinate: Coordinate) -> bool:
        latitude, longitude = coordinate
        return self.south <= latitude <= self.north and self.west <= longitude <= self.east


@dataclass(frozen=True, slots=True)
class Country:
    code: str
    alpha3_code: str
    name: str
    areas: tuple[BoundingBox, ...]
    time_zones: frozenset[str]
    uses_state_codes: bool = False
    routing_notice: str | None = None

    def may_contain(self, coordinate: Coordinate) -> bool:
        return any(area.contains(coordinate) for area in self.areas)

    @property
    def only_time_zone(self) -> str | None:
        return next(iter(self.time_zones)) if len(self.time_zones) == 1 else None


COUNTRIES = {
    country.code: country
    for country in (
        Country(
            code='US',
            alpha3_code='USA',
            name='United States',
            areas=(
                BoundingBox(24.3, -125.0, 49.4, -66.9),
                BoundingBox(51.0, -180.0, 71.5, -129.9),
                BoundingBox(18.8, -160.4, 22.3, -154.7),
            ),
            time_zones=frozenset(
                {
                    'America/Adak',
                    'America/Anchorage',
                    'America/Boise',
                    'America/Chicago',
                    'America/Denver',
                    'America/Detroit',
                    'America/Indiana/Indianapolis',
                    'America/Indiana/Knox',
                    'America/Indiana/Marengo',
                    'America/Indiana/Petersburg',
                    'America/Indiana/Tell_City',
                    'America/Indiana/Vevay',
                    'America/Indiana/Vincennes',
                    'America/Indiana/Winamac',
                    'America/Juneau',
                    'America/Kentucky/Louisville',
                    'America/Kentucky/Monticello',
                    'America/Los_Angeles',
                    'America/Menominee',
                    'America/Metlakatla',
                    'America/New_York',
                    'America/Nome',
                    'America/North_Dakota/Beulah',
                    'America/North_Dakota/Center',
                    'America/North_Dakota/New_Salem',
                    'America/Phoenix',
                    'America/Sitka',
                    'America/Yakutat',
                    'Pacific/Honolulu',
                }
            ),
            uses_state_codes=True,
        ),
        Country(
            code='IN',
            alpha3_code='IND',
            name='India',
            areas=(
                BoundingBox(6.7, 68.1, 37.1, 89.0),
                BoundingBox(21.9, 89.0, 29.5, 97.5),
                BoundingBox(6.7, 92.2, 13.7, 94.0),
            ),
            time_zones=frozenset({'Asia/Kolkata'}),
            routing_notice=(
                'Truck height, width and weight limits in India may be missing from the map data. '
                'Check local limits and truck entry times before travel.'
            ),
        ),
    )
}


def format_country_names(countries: Iterable[Country]) -> str:
    *others, last = [country.name for country in countries]
    return f'{", ".join(others)} or {last}' if others else last
