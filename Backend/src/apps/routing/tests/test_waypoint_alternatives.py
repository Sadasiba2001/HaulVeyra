import time
from collections.abc import Sequence
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from src.apps.routing.entities import ProviderRoutes, Route, RouteRequest, ShapingArea
from src.apps.routing.interfaces.shaped_route_provider import ShapedRouteProvider
from src.apps.routing.services.route_filters import has_backtracking
from src.apps.routing.services.shaping_areas import create_shaping_areas
from src.apps.routing.services.waypoint_alternatives import WaypointAlternativesProvider
from src.apps.routing.tests.factories import (
    create_line,
    create_provider_routes,
    create_route,
    create_route_request,
)
from src.common.exceptions import ExternalServiceTimeoutError, ExternalServiceUnavailableError
from src.common.execution_budget import execution_budget, get_remaining_seconds

SUGGESTED = create_route(create_line(40))


def create_spur() -> Route:
    line = create_line(41)
    return create_route((*line, *reversed(line[20:]), *create_line(42)))


class WaypointAlternativesTests(SimpleTestCase):
    def setUp(self) -> None:
        self.source = Mock(spec=ShapedRouteProvider)
        self.request = create_route_request()

    def find_routes(
        self, suggested: Sequence[Route], candidates: Sequence[Route | Exception] = ()
    ) -> ProviderRoutes:
        self.source.find_routes.return_value = create_provider_routes(*suggested)
        self.source.find_route_through.side_effect = [
            item if isinstance(item, Exception) else create_provider_routes(item)
            for item in candidates
        ]
        return WaypointAlternativesProvider(self.source).find_routes(self.request, 3)

    def test_does_not_search_when_three_routes_are_suggested(self) -> None:
        routes = [create_route(create_line(latitude)) for latitude in (40, 41, 42)]

        result = self.find_routes(routes)

        self.assertEqual(result.routes, tuple(routes))
        self.assertEqual(result.notices, ())
        self.source.find_route_through.assert_not_called()

    def test_completes_missing_routes_with_the_fastest_alternatives(self) -> None:
        slow = create_route(create_line(41), duration_seconds=10_000)
        fast = create_route(create_line(42), duration_seconds=8_000)
        medium = create_route(create_line(43), duration_seconds=9_000)
        duplicate = create_route(create_line(40), duration_seconds=7_300)

        result = self.find_routes([SUGGESTED], [slow, fast, medium, duplicate])

        self.assertEqual(result.routes, (SUGGESTED, fast, medium))
        self.assertIn('2 of the routes', result.notices[0])

    def test_never_returns_unsuitable_alternatives(self) -> None:
        candidates = [
            create_route(create_line(40)),
            create_route(create_line(41), country_codes=frozenset({'USA', 'CAN'})),
            create_route(create_line(42), duration_seconds=10_801),
            create_spur(),
        ]

        result = self.find_routes([SUGGESTED], candidates)

        self.assertEqual(result.routes, (SUGGESTED,))
        self.assertEqual(result.notices, ())

    def test_replaces_a_near_duplicate_suggestion(self) -> None:
        near_duplicate = create_route(create_line(40)[:90] + create_line(41)[90:])
        other = create_route(create_line(42))
        found = create_route(create_line(43))

        result = self.find_routes([SUGGESTED, near_duplicate, other], [found] * 4)

        self.assertEqual(result.routes, (SUGGESTED, other, found))

    def test_keeps_suggested_routes_when_searches_fail(self) -> None:
        result = self.find_routes(
            [SUGGESTED], [ExternalServiceTimeoutError(), ExternalServiceUnavailableError()] * 2
        )

        self.assertEqual(result.routes, (SUGGESTED,))

    def test_does_not_search_without_a_domestic_route(self) -> None:
        foreign = create_route(create_line(43), country_codes=frozenset({'CAN'}))

        for suggested in ((), (foreign,)):
            with self.subTest(suggested=len(suggested)):
                self.assertEqual(self.find_routes(suggested).routes, suggested)
                self.source.find_route_through.assert_not_called()

    def test_limits_search_time_and_requests(self) -> None:
        remaining: list[float] = []

        def record_budget(request: RouteRequest, area: ShapingArea) -> ProviderRoutes:
            remaining.append(get_remaining_seconds())
            return create_provider_routes(SUGGESTED)

        self.source.find_routes.return_value = create_provider_routes(SUGGESTED)
        self.source.find_route_through.side_effect = record_budget
        provider = WaypointAlternativesProvider(self.source)

        provider.find_routes(self.request, 3)
        self.assertEqual(len(remaining), 4)
        self.assertLessEqual(max(remaining), 10)

        remaining.clear()
        with execution_budget(1):
            provider.find_routes(self.request, 3)
        self.assertLessEqual(max(remaining), 1)

    def test_searches_run_at_the_same_time(self) -> None:
        def search_slowly(request: RouteRequest, area: ShapingArea) -> ProviderRoutes:
            time.sleep(0.05)
            return create_provider_routes(SUGGESTED)

        self.source.find_routes.return_value = create_provider_routes(SUGGESTED)
        self.source.find_route_through.side_effect = search_slowly
        started_at = time.perf_counter()

        WaypointAlternativesProvider(self.source).find_routes(self.request, 3)

        self.assertLess(time.perf_counter() - started_at, 0.15)


class ShapingAreaTests(SimpleTestCase):
    def test_places_areas_on_both_sides_of_the_route(self) -> None:
        areas = create_shaping_areas(create_route(create_line(40, 201)))

        self.assertEqual(
            [tuple(round(value, 4) for value in area.center) for area in areas],
            [(40.1532, -89), (39.8468, -89), (40.4596, -89), (39.5404, -89)],
        )
        self.assertEqual({area.radius_meters for area in areas}, {8518})

    def test_limits_radius(self) -> None:
        cases = ((10, 5_000), (3_000, 50_000))

        for point_count, expected_radius in cases:
            with self.subTest(point_count=point_count):
                area = create_shaping_areas(create_route(create_line(40, point_count)))[0]
                self.assertEqual(area.radius_meters, expected_radius)

    def test_returns_no_areas_for_a_round_trip(self) -> None:
        line = create_line(40)

        self.assertEqual(create_shaping_areas(create_route((*line, *reversed(line)))), ())


class BacktrackingTests(SimpleTestCase):
    def test_detects_out_and_back_detours(self) -> None:
        self.assertTrue(has_backtracking(create_spur()))
        self.assertFalse(has_backtracking(SUGGESTED))

    def test_searches_only_grid_cells(self) -> None:
        with patch('src.apps.routing.services.route_filters.MINIMUM_CELLS_BEFORE_RETURN', 200):
            self.assertFalse(has_backtracking(create_spur()))
