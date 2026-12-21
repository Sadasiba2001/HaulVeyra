from collections.abc import Sequence
from dataclasses import dataclass
from itertools import chain, islice

from src.apps.checkpoints.entities import Checkpoint, TimingMethod
from src.apps.checkpoints.exceptions import InvalidRouteGeometryError
from src.apps.checkpoints.services.checkpoint_generator import generate_checkpoints
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.route_analysis.entities import (
    CheckpointAssessment,
    RouteAssessment,
    RouteComparison,
)
from src.apps.route_analysis.services.route_comparison import compare_routes
from src.apps.routing.entities import Route, RoutePlan
from src.apps.routing.services.routing_service import RoutingService
from src.apps.trip_planning.entities import FailedRoute, TimelineSource, TripPlan, TripRequest
from src.apps.weather.entities import ArrivalPoint, WeatherReport
from src.apps.weather.services.weather_service import WeatherService
from src.common.concurrency_limiter import ConcurrencyLimiter
from src.common.execution_budget import execution_budget
from src.common.logging.stage_timing import log_stage_duration

ESTIMATED_TIMING_WARNING = (
    'Some arrival times are estimated from average speed, because the routing provider '
    'did not supply detailed timing.'
)


@dataclass(frozen=True, slots=True)
class RouteItinerary:
    route_id: str
    route: Route
    checkpoints: tuple[Checkpoint, ...]


class TripPlanningService:
    def __init__(
        self,
        routing_service: RoutingService,
        weather_service: WeatherService,
        risk_engine: RiskEngine,
        concurrency_limiter: ConcurrencyLimiter,
        timeout_seconds: float,
    ) -> None:
        self._routing_service = routing_service
        self._weather_service = weather_service
        self._risk_engine = risk_engine
        self._concurrency_limiter = concurrency_limiter
        self._timeout_seconds = timeout_seconds

    def plan_trip(self, request: TripRequest) -> TripPlan:
        with self._concurrency_limiter.acquire_slot(), execution_budget(self._timeout_seconds):
            with log_stage_duration('routing'):
                route_plan = self._routing_service.plan_routes(request.route_request)
            with log_stage_duration('checkpoints'):
                itineraries, failed_routes = build_itineraries(
                    route_plan.routes, request.checkpoint_interval_miles
                )
            with log_stage_duration('weather'):
                weather_report = self._weather_service.get_arrival_weather(
                    [
                        ArrivalPoint(checkpoint.coordinate, checkpoint.arrival_time)
                        for itinerary in itineraries
                        for checkpoint in itinerary.checkpoints
                    ]
                )
            with log_stage_duration('risk_analysis'):
                comparison = compare_routes(
                    self._assess_routes(
                        itineraries,
                        weather_report,
                        request.route_request.truck.cargo_weight_lb,
                    ),
                    [failed_route.route_id for failed_route in failed_routes],
                )
        return TripPlan(
            request=request,
            routing_provider=route_plan.provider,
            weather_provider=weather_report.provider,
            requested_route_count=route_plan.requested_route_count,
            comparison=comparison,
            forecast_freshness=weather_report.freshness,
            failed_routes=failed_routes,
            warnings=collect_warnings(route_plan, itineraries, weather_report, comparison),
            limitations=(
                route_plan.notices + weather_report.limitations + comparison.limitations
            ),
            attributions=route_plan.attributions + weather_report.attributions,
            timeline_source=build_timeline_source(request, itineraries),
        )

    def _assess_routes(
        self,
        itineraries: Sequence[RouteItinerary],
        weather_report: WeatherReport,
        cargo_weight_lb: float,
    ) -> list[RouteAssessment]:
        arrivals = iter(weather_report.arrivals)
        return [
            RouteAssessment(
                route_id=itinerary.route_id,
                route=itinerary.route,
                checkpoints=tuple(
                    CheckpointAssessment(
                        checkpoint=checkpoint,
                        weather=weather,
                        risk=self._risk_engine.assess(weather, cargo_weight_lb),
                    )
                    for checkpoint, weather in zip(
                        itinerary.checkpoints,
                        islice(arrivals, len(itinerary.checkpoints)),
                        strict=True,
                    )
                ),
            )
            for itinerary in itineraries
        ]


def build_itineraries(
    routes: Sequence[Route], interval_miles: int
) -> tuple[tuple[RouteItinerary, ...], tuple[FailedRoute, ...]]:
    itineraries = []
    failed_routes = []
    for number, route in enumerate(routes, start=1):
        route_id = f'route-{number}'
        try:
            checkpoints = generate_checkpoints(route, route_id, interval_miles)
        except InvalidRouteGeometryError as error:
            failed_routes.append(FailedRoute(route_id, error.code, error.message))
        else:
            itineraries.append(RouteItinerary(route_id, route, checkpoints))
    if not itineraries:
        raise InvalidRouteGeometryError()
    return tuple(itineraries), tuple(failed_routes)


def build_timeline_source(
    request: TripRequest, itineraries: Sequence[RouteItinerary]
) -> TimelineSource:
    return TimelineSource(
        departure_time=request.route_request.departure_time,
        cargo_weight_lb=request.route_request.truck.cargo_weight_lb,
        checkpoint_interval_miles=request.checkpoint_interval_miles,
        route_coordinates={
            itinerary.route_id: tuple(
                checkpoint.coordinate for checkpoint in itinerary.checkpoints
            )
            for itinerary in itineraries
        },
    )


def collect_warnings(
    route_plan: RoutePlan,
    itineraries: Sequence[RouteItinerary],
    weather_report: WeatherReport,
    comparison: RouteComparison,
) -> tuple[str, ...]:
    route_count_warnings = (route_plan.explanation,) if route_plan.explanation else ()
    checkpoints = chain.from_iterable(itinerary.checkpoints for itinerary in itineraries)
    has_estimated_timing = any(
        checkpoint.timing_method is TimingMethod.ESTIMATED for checkpoint in checkpoints
    )
    timing_warnings = (ESTIMATED_TIMING_WARNING,) if has_estimated_timing else ()
    provisional_warnings = (
        (comparison.provisional_reason,) if comparison.provisional_reason else ()
    )
    return (
        route_count_warnings
        + timing_warnings
        + provisional_warnings
        + weather_report.warnings
        + comparison.warnings
    )
