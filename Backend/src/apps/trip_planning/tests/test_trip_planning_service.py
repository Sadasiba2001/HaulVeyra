import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.checkpoints.exceptions import InvalidRouteGeometryError
from src.apps.risk.entities import RiskLevel
from src.apps.route_analysis.entities import AnalysisStatus, RecommendationOutcome
from src.apps.routing.entities import RouteTimingPoint
from src.apps.routing.exceptions import RouteNotFoundError
from src.apps.routing.tests.factories import create_line, create_route, create_route_request
from src.apps.trip_planning.entities import TripRequest
from src.apps.trip_planning.tests.factories import (
    CALM_WEATHER,
    create_routing_provider,
    create_trip_planning_service,
    create_weather_service,
)
from src.apps.weather.entities import WeatherIssue
from src.apps.weather.tests.factories import HOUR_COUNT, RETRIEVED_AT, FakeWeatherProvider
from src.common.clients import Quota, QuotaLimiter
from src.common.exceptions import (
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
    TooManyConcurrentRequestsError,
)
from src.common.execution_budget import get_remaining_seconds

DETAILED_TIMING = (
    RouteTimingPoint(0, 0, 0),
    RouteTimingPoint(50, 81_000, 3_600),
    RouteTimingPoint(99, 160_934.4, 7_200),
)
ROUTES = tuple(
    create_route(create_line(latitude), timing_points=DETAILED_TIMING) for latitude in (40, 41, 42)
)
BROKEN_ROUTE = create_route(((40.0, -90.0), (95.0, -90.0)))


def create_trip_request(interval_miles: int = 25, cargo_weight_lb: float = 20_000) -> TripRequest:
    route_request = create_route_request()
    truck = replace(route_request.truck, cargo_weight_lb=cargo_weight_lb)
    return TripRequest(replace(route_request, truck=truck), interval_miles)


class TripPlanningServiceTests(SimpleTestCase):
    def test_plans_complete_trip(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(*ROUTES), FakeWeatherProvider(**CALM_WEATHER)
        )

        plan = service.plan_trip(create_trip_request())

        self.assertEqual(plan.comparison.outcome, RecommendationOutcome.RECOMMENDED)
        self.assertEqual(plan.comparison.recommended_route_id, 'route-1')
        self.assertEqual(len(plan.comparison.routes), 3)
        self.assertEqual(plan.warnings, ())
        self.assertEqual(plan.failed_routes, ())
        self.assertEqual(plan.comparison.analysis_status, AnalysisStatus.COMPLETE)
        self.assertFalse(plan.comparison.is_provisional)
        self.assertEqual(plan.forecast_freshness.oldest_retrieved_at, RETRIEVED_AT)
        self.assertEqual(
            [attribution.text for attribution in plan.attributions], ['© TomTom', 'Fake weather']
        )
        self.assertTrue(any('rest breaks' in limitation for limitation in plan.limitations))

    def test_uses_weather_at_each_checkpoint_arrival(self) -> None:
        weather_provider = FakeWeatherProvider(
            **CALM_WEATHER | {'wind_speed_mph': tuple(float(hour) for hour in range(HOUR_COUNT))}
        )
        route = replace(ROUTES[0], duration_seconds=8 * 3600, timing_points=())
        service = create_trip_planning_service(create_routing_provider(route), weather_provider)

        plan = service.plan_trip(create_trip_request())

        checkpoints = plan.comparison.routes[0].analysis.assessment.checkpoints
        self.assertEqual(
            [item.checkpoint.arrival_time.hour for item in checkpoints], [14, 16, 18, 20, 22]
        )
        self.assertEqual(
            [item.weather.wind_speed_mph for item in checkpoints], [14, 16, 18, 20, 22]
        )

    def test_supports_every_interval(self) -> None:
        for interval, checkpoint_count in ((10, 11), (25, 5), (50, 3)):
            with self.subTest(interval=interval):
                service = create_trip_planning_service(
                    create_routing_provider(ROUTES[0]), FakeWeatherProvider(**CALM_WEATHER)
                )
                plan = service.plan_trip(create_trip_request(interval))
                self.assertEqual(
                    len(plan.comparison.routes[0].analysis.assessment.checkpoints),
                    checkpoint_count,
                )

    def test_deduplicates_weather_across_routes(self) -> None:
        shared_start = create_route(create_line(40)[:50] + create_line(41)[50:])
        weather_provider = FakeWeatherProvider(**CALM_WEATHER)
        service = create_trip_planning_service(
            create_routing_provider(ROUTES[0], shared_start), weather_provider
        )

        plan = service.plan_trip(create_trip_request())

        (batch,) = weather_provider.batches
        checkpoint_count = sum(
            len(route.analysis.assessment.checkpoints) for route in plan.comparison.routes
        )
        self.assertEqual(len(batch), len(set(batch)))
        self.assertLess(len(batch), checkpoint_count)

    def test_applies_cargo_weight_to_risk(self) -> None:
        cases = ((30_000, RiskLevel.HIGH), (40_000, RiskLevel.HIGH), (40_001, RiskLevel.SEVERE))

        for cargo_weight, expected_risk in cases:
            with self.subTest(cargo_weight=cargo_weight):
                weather = CALM_WEATHER | {'wind_speed_mph': (40.0,) * HOUR_COUNT}
                service = create_trip_planning_service(
                    create_routing_provider(ROUTES[0]), FakeWeatherProvider(**weather)
                )
                plan = service.plan_trip(create_trip_request(cargo_weight_lb=cargo_weight))
                self.assertEqual(
                    plan.comparison.routes[0].analysis.summary.overall_risk, expected_risk
                )

    def test_returns_routes_without_recommendation_when_weather_fails(self) -> None:
        for error in (ExternalServiceUnavailableError(), ExternalServiceTimeoutError()):
            with self.subTest(error=error.code):
                service = create_trip_planning_service(
                    create_routing_provider(*ROUTES), FakeWeatherProvider(failures=[error] * 2)
                )
                plan = service.plan_trip(create_trip_request())
                self.assertIsNone(plan.comparison.recommended_route_id)
                self.assertEqual(
                    plan.comparison.outcome, RecommendationOutcome.INSUFFICIENT_WEATHER_DATA
                )
                self.assertEqual(len(plan.comparison.routes), 3)
                self.assertEqual(
                    {
                        item.risk.overall_risk
                        for route in plan.comparison.routes
                        for item in route.analysis.assessment.checkpoints
                    },
                    {RiskLevel.UNKNOWN},
                )
                self.assertIn('15 checkpoint(s)', plan.warnings[0])

    def test_recommends_only_fully_assessed_route_when_quota_runs_out(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(*ROUTES),
            FakeWeatherProvider(**CALM_WEATHER),
            locations_per_minute=7,
        )

        plan = service.plan_trip(create_trip_request())

        self.assertEqual(plan.comparison.recommended_route_id, 'route-1')
        self.assertEqual(
            plan.comparison.routes[2].analysis.assessment.checkpoints[0].weather.issue,
            WeatherIssue.QUOTA_EXHAUSTED,
        )
        self.assertTrue(plan.comparison.is_provisional)
        self.assertEqual(plan.comparison.analysis_status, AnalysisStatus.PARTIAL)

    def test_retry_completes_a_provisional_trip_from_the_cache(self) -> None:
        clock = Mock(return_value=0.0)
        weather_provider = FakeWeatherProvider(**CALM_WEATHER)
        limiter = QuotaLimiter((Quota(8, 60),), clock=clock)
        service = create_trip_planning_service(
            create_routing_provider(*ROUTES),
            weather_provider,
            weather_service=create_weather_service(weather_provider, quota_limiter=limiter),
        )
        first = service.plan_trip(create_trip_request())
        clock.return_value = 61

        second = service.plan_trip(create_trip_request())

        self.assertTrue(first.comparison.is_provisional)
        self.assertFalse(second.comparison.is_provisional)
        self.assertEqual(second.comparison.analysis_status, AnalysisStatus.COMPLETE)
        self.assertEqual([len(batch) for batch in weather_provider.batches], [8, 7])

    def test_marks_weather_unknown_when_time_runs_out(self) -> None:
        routing_provider = create_routing_provider(*ROUTES)
        provider_routes = routing_provider.find_routes.return_value

        def find_routes_slowly(*_: object) -> object:
            time.sleep(0.02)
            return provider_routes

        routing_provider.find_routes.side_effect = find_routes_slowly
        weather_provider = FakeWeatherProvider()
        service = create_trip_planning_service(
            routing_provider, weather_provider, timeout_seconds=0.01
        )

        plan = service.plan_trip(create_trip_request())

        self.assertEqual(weather_provider.batches, [])
        self.assertIsNone(plan.comparison.recommended_route_id)
        (reason,) = plan.comparison.routes[0].analysis.summary.exclusion_reasons
        self.assertEqual(reason.code, 'time_limit_reached')

    def test_limits_concurrent_trips(self) -> None:
        started, finish = threading.Event(), threading.Event()
        routing_provider = create_routing_provider(*ROUTES)
        provider_routes = routing_provider.find_routes.return_value

        def wait_for_release(*_: object) -> object:
            started.set()
            finish.wait(5)
            return provider_routes

        routing_provider.find_routes.side_effect = wait_for_release
        service = create_trip_planning_service(
            routing_provider, FakeWeatherProvider(**CALM_WEATHER), max_concurrent_requests=1
        )

        with ThreadPoolExecutor(1) as executor:
            first = executor.submit(service.plan_trip, create_trip_request())
            started.wait(5)
            with self.assertRaises(TooManyConcurrentRequestsError):
                service.plan_trip(create_trip_request())
            finish.set()
            self.assertEqual(len(first.result().comparison.routes), 3)
        self.assertEqual(len(service.plan_trip(create_trip_request()).comparison.routes), 3)

    def test_marks_checkpoints_beyond_the_forecast_as_unknown(self) -> None:
        route = replace(ROUTES[0], duration_seconds=100 * 3600, timing_points=())
        service = create_trip_planning_service(
            create_routing_provider(route), FakeWeatherProvider(**CALM_WEATHER)
        )

        plan = service.plan_trip(create_trip_request())

        checkpoints = plan.comparison.routes[0].analysis.assessment.checkpoints
        self.assertEqual(checkpoints[0].risk.overall_risk, RiskLevel.LOW)
        self.assertEqual(checkpoints[-1].risk.overall_risk, RiskLevel.UNKNOWN)
        self.assertEqual(checkpoints[-1].weather.issue, WeatherIssue.OUTSIDE_FORECAST_RANGE)
        self.assertIsNone(plan.comparison.recommended_route_id)

    def test_reports_failed_route_and_keeps_the_others(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(BROKEN_ROUTE, ROUTES[1]), FakeWeatherProvider(**CALM_WEATHER)
        )

        plan = service.plan_trip(create_trip_request())

        self.assertEqual([failed.route_id for failed in plan.failed_routes], ['route-1'])
        self.assertIn('Provisional: route-1', plan.warnings[1])
        self.assertEqual(plan.comparison.recommended_route_id, 'route-2')

    def test_fails_when_no_route_can_be_analyzed(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(BROKEN_ROUTE), FakeWeatherProvider()
        )

        with self.assertRaises(InvalidRouteGeometryError):
            service.plan_trip(create_trip_request())

    def test_explains_missing_alternatives_and_estimated_timing(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(replace(ROUTES[0], timing_points=())),
            FakeWeatherProvider(**CALM_WEATHER),
        )

        plan = service.plan_trip(create_trip_request())

        self.assertIn('supplied 1 distinct truck route(s)', plan.warnings[0])
        self.assertIn('estimated from average speed', plan.warnings[1])

    def test_propagates_routing_errors_without_requesting_weather(self) -> None:
        routing_provider = create_routing_provider()
        weather_provider = FakeWeatherProvider()
        service = create_trip_planning_service(routing_provider, weather_provider)

        with self.assertRaises(RouteNotFoundError):
            service.plan_trip(create_trip_request())
        self.assertEqual(weather_provider.batches, [])

    def test_limits_execution_time(self) -> None:
        remaining_seconds: list[float] = []
        routing_provider = create_routing_provider(*ROUTES)
        provider_routes = routing_provider.find_routes.return_value

        def find_routes(*_: object) -> object:
            remaining_seconds.append(get_remaining_seconds())
            return provider_routes

        routing_provider.find_routes.side_effect = find_routes
        service = create_trip_planning_service(
            routing_provider, FakeWeatherProvider(**CALM_WEATHER), timeout_seconds=5
        )

        service.plan_trip(create_trip_request())

        self.assertLessEqual(remaining_seconds[0], 5)

    def test_logs_stage_durations(self) -> None:
        service = create_trip_planning_service(
            create_routing_provider(*ROUTES), FakeWeatherProvider(**CALM_WEATHER)
        )

        with self.assertLogs('src.common.logging.stage_timing', 'INFO') as logs:
            service.plan_trip(create_trip_request())

        for stage, message in zip(
            ('routing', 'checkpoints', 'weather', 'risk_analysis'), logs.output, strict=True
        ):
            self.assertRegex(message, rf'stage={stage} duration_ms=\d')
