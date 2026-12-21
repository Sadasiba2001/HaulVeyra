from dataclasses import dataclass
from datetime import datetime
from typing import Self

from src.common.attribution import Attribution
from src.common.geography.countries import Country
from src.common.geography.polyline import Coordinate, decode_polyline
from src.common.units import meters_to_miles


@dataclass(frozen=True, slots=True)
class TruckProfile:
    cargo_weight_lb: float
    empty_weight_lb: float
    height_ft: float
    width_ft: float
    length_ft: float
    axle_count: int
    axle_weight_lb: float

    @property
    def total_weight_lb(self) -> float:
        return self.cargo_weight_lb + self.empty_weight_lb


@dataclass(frozen=True, slots=True)
class RouteRequest:
    origin: Coordinate
    destination: Coordinate
    departure_time: datetime
    truck: TruckProfile
    countries: tuple[Country, ...]


@dataclass(frozen=True, slots=True)
class ShapingArea:
    center: Coordinate
    radius_meters: int


@dataclass(frozen=True, slots=True)
class RouteGeometry:
    encoded_polyline: str
    precision: int
    coordinates: tuple[Coordinate, ...]

    @classmethod
    def from_encoded(cls, encoded_polyline: str, precision: int) -> Self:
        return cls(encoded_polyline, precision, decode_polyline(encoded_polyline, precision))


@dataclass(frozen=True, slots=True)
class RouteTimingPoint:
    point_index: int
    distance_meters: float
    elapsed_seconds: float

    @property
    def distance_miles(self) -> float:
        return round(meters_to_miles(self.distance_meters), 2)


@dataclass(frozen=True, slots=True)
class Route:
    geometry: RouteGeometry
    distance_meters: float
    duration_seconds: float
    departure_time: datetime
    arrival_time: datetime
    timing_points: tuple[RouteTimingPoint, ...]
    country_codes: frozenset[str]
    has_unclassified_roads: bool = False

    def __post_init__(self) -> None:
        last_point_index = len(self.geometry.coordinates) - 1
        if last_point_index < 1:
            raise ValueError('Route must include geometry')
        if any(point.point_index > last_point_index for point in self.timing_points):
            raise ValueError('Route timing points must refer to its geometry')

    @property
    def distance_miles(self) -> float:
        return round(meters_to_miles(self.distance_meters), 1)


@dataclass(frozen=True, slots=True)
class ProviderRoutes:
    provider: str
    routes: tuple[Route, ...]
    attributions: tuple[Attribution, ...]
    notices: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class RoutePlan:
    provider: str
    truck: TruckProfile
    routes: tuple[Route, ...]
    requested_route_count: int
    explanation: str | None
    notices: tuple[str, ...]
    attributions: tuple[Attribution, ...]
