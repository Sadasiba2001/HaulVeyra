from collections.abc import Sequence
from datetime import timedelta
from typing import Any

from src.apps.checkpoints.entities import Checkpoint, TimingMethod
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.route_analysis.entities import CheckpointAssessment, RouteAssessment
from src.apps.routing.tests.factories import DEPARTURE_TIME, create_line, create_route
from src.apps.weather.entities import WeatherIssue, WeatherStatus
from src.apps.weather.tests.factories import create_arrival_weather
from src.common.units import METERS_PER_MILE

LOW: dict[str, Any] = {}
MODERATE = {'wind_speed_mph': 30.0}
HIGH = {'wind_speed_mph': 40.0}
SEVERE = {'wind_speed_mph': 50.0}
NO_TRAVEL = {'wind_speed_mph': 60.0}
HIGH_RAIN = {'rain_in_per_hour': 0.3}
UNKNOWN = {
    'status': WeatherStatus.UNAVAILABLE,
    'issue': WeatherIssue.PROVIDER_UNAVAILABLE,
    'wind_speed_mph': None,
    'rain_in_per_hour': None,
    'snowfall_in_per_hour': None,
}


def create_assessment(
    route_id: str,
    weather_values: Sequence[dict[str, Any]],
    *,
    distances: Sequence[float] | None = None,
    hours: float = 2,
) -> RouteAssessment:
    miles = distances or [index * 25 for index in range(len(weather_values))]
    risk_engine = RiskEngine()
    checkpoints = []
    for sequence, (values, distance) in enumerate(
        zip(weather_values, miles, strict=True), start=1
    ):
        weather = create_arrival_weather(**values)
        elapsed_seconds = round(hours * 3600 * distance / miles[-1])
        checkpoints.append(
            CheckpointAssessment(
                Checkpoint(
                    id=f'{route_id}-checkpoint-{sequence}',
                    sequence=sequence,
                    latitude=40,
                    longitude=-90,
                    distance_miles=distance,
                    arrival_time=DEPARTURE_TIME + timedelta(seconds=elapsed_seconds),
                    elapsed_seconds=elapsed_seconds,
                    timing_method=TimingMethod.INTERPOLATED,
                ),
                weather,
                risk_engine.assess(weather, 20_000),
            )
        )
    return RouteAssessment(
        route_id,
        create_route(
            create_line(40),
            distance_meters=miles[-1] * METERS_PER_MILE,
            duration_seconds=hours * 3600,
            arrival_time=DEPARTURE_TIME + timedelta(hours=hours),
        ),
        tuple(checkpoints),
    )
