from concurrent.futures import ThreadPoolExecutor
from typing import Any
from unittest.mock import patch

from django.core.cache import caches
from django.test import SimpleTestCase, override_settings
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.test import APIRequestFactory
from rest_framework.views import APIView

from src.apps.geocoding.controllers.autocomplete_controller import AutocompleteController
from src.apps.health.controllers.health_controller import HealthController
from src.apps.routing.controllers.route_controller import RouteController
from src.apps.trip_planning.controllers.trip_plan_controller import TripPlanController
from src.apps.trip_planning.controllers.weather_timeline_controller import (
    WeatherTimelineController,
)
from src.common.throttling import THROTTLING_CACHE_ALIAS, ClientRateThrottle

RATES = {'cheap': '3/minute', 'expensive': '1/minute'}


class CheapView(APIView):
    throttle_scope = 'cheap'

    def get(self, request: Request) -> Response:
        return Response()


class ExpensiveView(CheapView):
    throttle_scope = 'expensive'


class ThrottlingTests(SimpleTestCase):
    def setUp(self) -> None:
        caches[THROTTLING_CACHE_ALIAS].clear()
        self.addCleanup(caches[THROTTLING_CACHE_ALIAS].clear)
        patcher = patch.object(ClientRateThrottle, 'THROTTLE_RATES', RATES)
        patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, view: type[APIView], address: str = '10.0.0.1', **headers: str) -> Any:
        request = APIRequestFactory().get('/', REMOTE_ADDR=address, headers=headers)
        return view.as_view()(request)

    def test_returns_standard_error_with_retry_after(self) -> None:
        for _ in range(3):
            self.assertEqual(self.get(CheapView).status_code, status.HTTP_200_OK)

        response = self.get(CheapView)

        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIs(response.data['success'], False)
        self.assertEqual(response.data['errors'], {'code': 'throttled'})
        self.assertTrue(1 <= int(response['Retry-After']) <= 60)

    def test_counts_clients_and_scopes_separately(self) -> None:
        self.assertEqual(self.get(ExpensiveView).status_code, status.HTTP_200_OK)

        self.assertEqual(self.get(ExpensiveView).status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(self.get(CheapView).status_code, status.HTTP_200_OK)
        self.assertEqual(self.get(ExpensiveView, '10.0.0.2').status_code, status.HTTP_200_OK)

    def test_ignores_forwarded_header_without_trusted_proxy(self) -> None:
        self.get(ExpensiveView, **{'X-Forwarded-For': '203.0.113.1'})

        response = self.get(ExpensiveView, **{'X-Forwarded-For': '203.0.113.2'})

        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_uses_address_added_by_trusted_proxy(self) -> None:
        with override_settings(REST_FRAMEWORK={'NUM_PROXIES': 1}):
            first = self.get(ExpensiveView, **{'X-Forwarded-For': '1.1.1.1, 203.0.113.1'})
            spoofed = self.get(ExpensiveView, **{'X-Forwarded-For': '2.2.2.2, 203.0.113.1'})
            other = self.get(ExpensiveView, **{'X-Forwarded-For': '1.1.1.1, 203.0.113.2'})

        self.assertEqual(
            [first.status_code, spoofed.status_code, other.status_code],
            [status.HTTP_200_OK, status.HTTP_429_TOO_MANY_REQUESTS, status.HTTP_200_OK],
        )

    def test_enforces_limit_for_concurrent_requests(self) -> None:
        with ThreadPoolExecutor(10) as executor:
            responses = list(executor.map(lambda _: self.get(CheapView), range(30)))

        accepted = [item for item in responses if item.status_code == status.HTTP_200_OK]
        self.assertEqual(len(accepted), 3)

    def test_protects_costly_endpoints_only(self) -> None:
        configured_scopes = api_settings.DEFAULT_THROTTLE_RATES
        for controller in (
            AutocompleteController,
            RouteController,
            WeatherTimelineController,
            TripPlanController,
        ):
            with self.subTest(controller=controller.__name__):
                self.assertIn(controller.throttle_scope, configured_scopes)
                self.assertEqual(controller.throttle_classes, [ClientRateThrottle])
        self.assertFalse(hasattr(HealthController, 'throttle_scope'))
