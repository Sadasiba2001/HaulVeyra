from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime

from src.apps.risk.entities import CargoWeightCategory, RiskLevel
from src.apps.risk.policy import categorize_cargo_weight
from src.apps.route_analysis.entities import RouteComparison
from src.apps.routing.entities import RouteRequest
from src.apps.weather.entities import (
    ArrivalWeather,
    ForecastFreshness,
    TimelineHour,
    WeatherIssue,
)
from src.common.attribution import Attribution
from src.common.geography.polyline import Coordinate


@dataclass(frozen=True, slots=True)
class TripRequest:
    route_request: RouteRequest
    checkpoint_interval_miles: int

    @property
    def cargo_weight_category(self) -> CargoWeightCategory:
        return categorize_cargo_weight(self.route_request.truck.cargo_weight_lb)


@dataclass(frozen=True, slots=True)
class TimelineSource:
    departure_time: datetime
    cargo_weight_lb: float
    checkpoint_interval_miles: int
    route_coordinates: Mapping[str, tuple[Coordinate, ...]]


@dataclass(frozen=True, slots=True)
class FailedRoute:
    route_id: str
    code: str
    reason: str


@dataclass(frozen=True, slots=True)
class TripPlan:
    request: TripRequest
    routing_provider: str
    weather_provider: str
    requested_route_count: int
    comparison: RouteComparison
    forecast_freshness: ForecastFreshness | None
    failed_routes: tuple[FailedRoute, ...]
    warnings: tuple[str, ...]
    limitations: tuple[str, ...]
    attributions: tuple[Attribution, ...]
    timeline_source: TimelineSource


@dataclass(frozen=True, slots=True)
class HourCoverage:
    hour: TimelineHour
    coverage_percent: float


@dataclass(frozen=True, slots=True)
class CorridorSample:
    id: str
    location: Coordinate
    forecast_grid_location: Coordinate | None
    route_ids: tuple[str, ...]
    checkpoint_ids: tuple[str, ...]
    weather: tuple[ArrivalWeather, ...]
    risk_levels: tuple[RiskLevel, ...]
    issues: tuple[WeatherIssue, ...]


@dataclass(frozen=True, slots=True)
class WeatherTimeline:
    source: TimelineSource
    weather_provider: str
    hours: tuple[HourCoverage, ...]
    samples: tuple[CorridorSample, ...]
    coverage_percent: float
    freshness: ForecastFreshness | None
    limitations: tuple[str, ...]
    attributions: tuple[Attribution, ...]
