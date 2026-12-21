import logging
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from dataclasses import replace

from src.apps.routing.entities import ProviderRoutes, Route, RouteRequest, ShapingArea
from src.apps.routing.interfaces.shaped_route_provider import ShapedRouteProvider
from src.apps.routing.services.route_filters import (
    has_backtracking,
    remove_duplicate_routes,
    select_domestic_routes,
)
from src.apps.routing.services.shaping_areas import create_shaping_areas
from src.common.exceptions import ApplicationError
from src.common.execution_budget import execution_budget

SEARCH_TIMEOUT_SECONDS = 10
MAXIMUM_DURATION_RATIO = 1.5
WAYPOINT_NOTICE = (
    'The routing provider suggested too few distinct routes, so {count} of the routes '
    'came from asking it to pass through a different area.'
)

logger = logging.getLogger(__name__)


class WaypointAlternativesProvider:
    def __init__(self, provider: ShapedRouteProvider) -> None:
        self._provider = provider

    def find_routes(self, request: RouteRequest, route_count: int) -> ProviderRoutes:
        provider_routes = self._provider.find_routes(request, route_count)
        suggested = remove_duplicate_routes(
            select_domestic_routes(provider_routes.routes, request.countries)
        )
        if not suggested or len(suggested) >= route_count:
            return provider_routes

        completed = self._add_alternatives(request, suggested)[:route_count]
        added_count = len(completed) - len(suggested)
        logger.info('Waypoint alternatives suggested=%s added=%s', len(suggested), added_count)
        if added_count == 0:
            return provider_routes
        return replace(
            provider_routes,
            routes=completed,
            notices=(*provider_routes.notices, WAYPOINT_NOTICE.format(count=added_count)),
        )

    def _add_alternatives(
        self, request: RouteRequest, suggested: Sequence[Route]
    ) -> tuple[Route, ...]:
        fastest_route = min(suggested, key=get_duration)
        found = self._find_candidates(request, create_shaping_areas(fastest_route))
        candidates = [
            route
            for route in select_domestic_routes(found, request.countries)
            if route.duration_seconds <= fastest_route.duration_seconds * MAXIMUM_DURATION_RATIO
            and not has_backtracking(route)
        ]
        return remove_duplicate_routes([*suggested, *sorted(candidates, key=get_duration)])

    def _find_candidates(
        self, request: RouteRequest, shaping_areas: Sequence[ShapingArea]
    ) -> list[Route]:
        if not shaping_areas:
            return []
        with (
            execution_budget(SEARCH_TIMEOUT_SECONDS),
            ThreadPoolExecutor(len(shaping_areas)) as executor,
        ):
            searches = [
                executor.submit(copy_context().run, self._find_candidate, request, area)
                for area in shaping_areas
            ]
            return [route for search in searches for route in search.result()]

    def _find_candidate(
        self, request: RouteRequest, shaping_area: ShapingArea
    ) -> tuple[Route, ...]:
        try:
            return self._provider.find_route_through(request, shaping_area).routes
        except ApplicationError as error:
            logger.info('Waypoint alternative skipped reason=%s', error.code)
            return ()


def get_duration(route: Route) -> float:
    return route.duration_seconds
