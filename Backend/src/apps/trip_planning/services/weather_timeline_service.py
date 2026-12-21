from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import chain

from src.apps.checkpoints.services.checkpoint_generator import build_checkpoint_id
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.trip_planning.entities import (
    CorridorSample,
    HourCoverage,
    TimelineSource,
    WeatherTimeline,
)
from src.apps.weather.entities import LocationWeather, TimelineHour, WeatherStatus
from src.apps.weather.services.weather_service import WeatherService, to_forecast_location
from src.common.execution_budget import execution_budget
from src.common.geography.polyline import Coordinate
from src.common.logging.stage_timing import log_stage_duration

TIMELINE_LIMITATIONS = (
    'Each timeline hour shows every location at the same moment. It does not recalculate '
    'the trip for another departure time, and it is not the weather at truck arrival.',
    'Weather is sampled only at the listed locations. Values drawn between them are estimates.',
    'Sample density is not weather intensity, because alternative routes can share roads.',
)


@dataclass(slots=True)
class LocationReferences:
    route_ids: dict[str, None]
    checkpoint_ids: list[str]


class WeatherTimelineService:
    def __init__(
        self, weather_service: WeatherService, risk_engine: RiskEngine, timeout_seconds: float
    ) -> None:
        self._weather_service = weather_service
        self._risk_engine = risk_engine
        self._timeout_seconds = timeout_seconds

    def build_timeline(self, source: TimelineSource) -> WeatherTimeline:
        with execution_budget(self._timeout_seconds):
            with log_stage_duration('timeline_weather'):
                report = self._weather_service.get_timeline(
                    chain.from_iterable(source.route_coordinates.values()), source.departure_time
                )
            with log_stage_duration('timeline_risk'):
                references = group_references_by_location(source)
                samples = tuple(
                    self._build_sample(
                        number, weather, references[weather.location], source.cargo_weight_lb
                    )
                    for number, weather in enumerate(report.locations, start=1)
                )
        hours = measure_hour_coverage(report.hours, report.locations)
        return WeatherTimeline(
            source=source,
            weather_provider=report.provider,
            hours=hours,
            samples=samples,
            coverage_percent=round(sum(item.coverage_percent for item in hours) / len(hours), 1),
            freshness=report.freshness,
            limitations=TIMELINE_LIMITATIONS + report.limitations,
            attributions=report.attributions,
        )

    def _build_sample(
        self,
        number: int,
        location: LocationWeather,
        references: LocationReferences,
        cargo_weight_lb: float,
    ) -> CorridorSample:
        return CorridorSample(
            id=f'sample-{number}',
            location=location.location,
            forecast_grid_location=location.grid_location,
            route_ids=tuple(references.route_ids),
            checkpoint_ids=tuple(references.checkpoint_ids),
            weather=location.hourly_weather,
            risk_levels=tuple(
                self._risk_engine.get_overall_risk(weather, cargo_weight_lb)
                for weather in location.hourly_weather
            ),
            issues=tuple(
                dict.fromkeys(
                    weather.issue for weather in location.hourly_weather if weather.issue
                )
            ),
        )


def group_references_by_location(source: TimelineSource) -> dict[Coordinate, LocationReferences]:
    references: dict[Coordinate, LocationReferences] = defaultdict(
        lambda: LocationReferences({}, [])
    )
    for route_id, coordinates in source.route_coordinates.items():
        for sequence, coordinate in enumerate(coordinates, start=1):
            reference = references[to_forecast_location(coordinate)]
            reference.route_ids[route_id] = None
            reference.checkpoint_ids.append(build_checkpoint_id(route_id, sequence))
    return references


def measure_hour_coverage(
    hours: Sequence[TimelineHour], locations: Sequence[LocationWeather]
) -> tuple[HourCoverage, ...]:
    return tuple(
        HourCoverage(
            hour,
            round(
                100
                * sum(
                    location.hourly_weather[hour.offset_hours].status is WeatherStatus.AVAILABLE
                    for location in locations
                )
                / len(locations),
                1,
            ),
        )
        for hour in hours
    )
