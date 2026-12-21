from unittest.mock import Mock

from django.test import SimpleTestCase

from src.apps.routing.exceptions import RouteNotFoundError, UnsupportedTripAreaError
from src.apps.routing.interfaces.routing_provider import RoutingProvider
from src.apps.routing.services.routing_service import RoutingService
from src.apps.routing.tests.factories import (
    create_line,
    create_provider_routes,
    create_route,
    create_route_request,
)
from src.common.exceptions import (
    ExternalServiceError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
)


class RoutingServiceTests(SimpleTestCase):
    def setUp(self) -> None:
        self.primary = Mock(spec=RoutingProvider)
        self.fallback = Mock(spec=RoutingProvider)
        self.service = RoutingService(self.primary, self.fallback)
        self.request = create_route_request()

    def test_returns_three_distinct_routes(self) -> None:
        routes = [create_route(create_line(latitude)) for latitude in (40, 41, 42, 43)]
        self.primary.find_routes.return_value = create_provider_routes(*routes)

        plan = self.service.plan_routes(self.request)

        self.assertEqual(plan.routes, tuple(routes[:3]))
        self.assertIsNone(plan.explanation)
        self.assertIs(plan.truck, self.request.truck)
        self.primary.find_routes.assert_called_once_with(self.request, 3)
        self.fallback.find_routes.assert_not_called()

    def test_discloses_planning_limitations(self) -> None:
        self.primary.find_routes.return_value = create_provider_routes(
            create_route(create_line(40))
        )

        notices = ' '.join(self.service.plan_routes(self.request).notices)

        self.assertIn('rest breaks', notices)
        self.assertIn('do not guarantee legal truck clearance', notices)

    def test_removes_duplicates_and_explains_missing_routes(self) -> None:
        original = create_route(create_line(40))
        mostly_shared = create_route(create_line(40)[:90] + create_line(41)[90:])
        partly_shared = create_route(create_line(40)[:50] + create_line(41)[50:])
        self.primary.find_routes.return_value = create_provider_routes(
            original, original, mostly_shared, partly_shared
        )

        plan = self.service.plan_routes(self.request)

        self.assertEqual(plan.routes, (original, partly_shared))
        self.assertEqual(
            plan.explanation,
            'Only 2 distinct truck route(s) could be found instead of the 3 requested.',
        )

    def test_excludes_routes_leaving_the_united_states(self) -> None:
        domestic = create_route(create_line(40))
        through_canada = create_route(create_line(43), country_codes=frozenset({'USA', 'CAN'}))
        self.primary.find_routes.return_value = create_provider_routes(through_canada, domestic)

        self.assertEqual(self.service.plan_routes(self.request).routes, (domestic,))

        self.primary.find_routes.return_value = create_provider_routes(through_canada)
        with self.assertRaises(UnsupportedTripAreaError):
            self.service.plan_routes(self.request)

    def test_keeps_routes_inside_india(self) -> None:
        domestic = create_route(create_line(20), country_codes=frozenset({'IND'}))
        through_nepal = create_route(create_line(27), country_codes=frozenset({'IND', 'NPL'}))
        self.primary.find_routes.return_value = create_provider_routes(through_nepal, domestic)

        plan = self.service.plan_routes(create_route_request('IN'))

        self.assertEqual(plan.routes, (domestic,))
        self.assertIn('limits in India may be missing', ' '.join(plan.notices))

    def test_warns_about_roads_not_marked_for_trucks(self) -> None:
        for has_unclassified_roads in (True, False):
            with self.subTest(has_unclassified_roads=has_unclassified_roads):
                self.primary.find_routes.return_value = create_provider_routes(
                    create_route(
                        create_line(40), has_unclassified_roads=has_unclassified_roads
                    )
                )
                notices = ' '.join(self.service.plan_routes(self.request).notices)
                self.assertEqual('open to trucks' in notices, has_unclassified_roads)
                self.assertNotIn('India', notices)

    def test_reports_missing_routes(self) -> None:
        self.primary.find_routes.return_value = create_provider_routes()

        with self.assertRaises(RouteNotFoundError):
            self.service.plan_routes(self.request)

    def test_uses_fallback_for_temporary_failures(self) -> None:
        self.fallback.find_routes.return_value = create_provider_routes(
            create_route(create_line(40)), provider='valhalla'
        )

        for error in (ExternalServiceUnavailableError(), ExternalServiceTimeoutError()):
            with self.subTest(error=error.code):
                self.primary.find_routes.side_effect = error
                self.assertEqual(self.service.plan_routes(self.request).provider, 'valhalla')

    def test_does_not_use_fallback_for_permanent_failures(self) -> None:
        for error in (ExternalServiceError(), RouteNotFoundError()):
            with self.subTest(error=error.code):
                self.primary.find_routes.side_effect = error
                with self.assertRaises(type(error)):
                    self.service.plan_routes(self.request)
        self.fallback.find_routes.assert_not_called()

    def test_reports_primary_failure_when_both_providers_fail(self) -> None:
        self.primary.find_routes.side_effect = ExternalServiceTimeoutError()
        self.fallback.find_routes.side_effect = ExternalServiceUnavailableError()

        with self.assertRaises(ExternalServiceTimeoutError):
            self.service.plan_routes(self.request)
