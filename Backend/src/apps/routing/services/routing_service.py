from src.apps.routing.entities import ProviderRoutes, Route, RoutePlan, RouteRequest
from src.apps.routing.exceptions import RouteNotFoundError, UnsupportedTripAreaError
from src.apps.routing.interfaces.routing_provider import RoutingProvider
from src.apps.routing.services.route_filters import (
    remove_duplicate_routes,
    select_domestic_routes,
)
from src.common.clients import call_with_fallback
from src.common.geography.countries import Country

REQUESTED_ROUTE_COUNT = 3
PLANNING_NOTICES = (
    'Travel times exclude mandatory driver rest breaks.',
    'Routes are planning estimates and do not guarantee legal truck clearance or safe travel.',
)
UNCLASSIFIED_ROADS_NOTICE = (
    'Parts of these routes use roads that the map data does not mark as open to trucks. '
    'Check the roads near the start and end of the trip.'
)


class RoutingService:
    def __init__(
        self, primary_provider: RoutingProvider, fallback_provider: RoutingProvider | None
    ) -> None:
        self._primary_provider = primary_provider
        self._fallback_provider = fallback_provider

    def plan_routes(self, request: RouteRequest) -> RoutePlan:
        provider_routes = self._find_provider_routes(request)
        routes = remove_duplicate_routes(
            require_domestic_routes(provider_routes.routes, request.countries)
        )[:REQUESTED_ROUTE_COUNT]
        return RoutePlan(
            provider=provider_routes.provider,
            truck=request.truck,
            routes=routes,
            requested_route_count=REQUESTED_ROUTE_COUNT,
            explanation=explain_route_count(len(routes)),
            notices=(
                *PLANNING_NOTICES,
                *find_route_notices(routes, request.countries),
                *provider_routes.notices,
            ),
            attributions=provider_routes.attributions,
        )

    def _find_provider_routes(self, request: RouteRequest) -> ProviderRoutes:
        fallback_provider = self._fallback_provider
        return call_with_fallback(
            lambda: self._primary_provider.find_routes(request, REQUESTED_ROUTE_COUNT),
            fallback_provider
            and (lambda: fallback_provider.find_routes(request, REQUESTED_ROUTE_COUNT)),
        )


def require_domestic_routes(
    routes: tuple[Route, ...], countries: tuple[Country, ...]
) -> tuple[Route, ...]:
    if not routes:
        raise RouteNotFoundError()
    domestic_routes = select_domestic_routes(routes, countries)
    if not domestic_routes:
        raise UnsupportedTripAreaError()
    return domestic_routes


def find_route_notices(
    routes: tuple[Route, ...], countries: tuple[Country, ...]
) -> tuple[str, ...]:
    country_codes = frozenset[str]().union(*(route.country_codes for route in routes))
    notices = [
        country.routing_notice
        for country in countries
        if country.routing_notice and country.alpha3_code in country_codes
    ]
    if any(route.has_unclassified_roads for route in routes):
        notices.append(UNCLASSIFIED_ROADS_NOTICE)
    return tuple(notices)


def explain_route_count(route_count: int) -> str | None:
    if route_count >= REQUESTED_ROUTE_COUNT:
        return None
    return (
        f'Only {route_count} distinct truck route(s) could be found '
        f'instead of the {REQUESTED_ROUTE_COUNT} requested.'
    )
