from src.apps.routing.entities import ProviderRoutes, Route, RoutePlan, RouteRequest
from src.apps.routing.exceptions import RouteNotFoundError, UnsupportedTripAreaError
from src.apps.routing.interfaces.routing_provider import RoutingProvider
from src.apps.routing.services.route_deduplication import remove_duplicate_routes
from src.common.clients import call_with_fallback

REQUESTED_ROUTE_COUNT = 3
SUPPORTED_COUNTRY_CODES = frozenset({'USA'})
PLANNING_NOTICES = (
    'Travel times exclude mandatory driver rest breaks.',
    'Routes are planning estimates and do not guarantee legal truck clearance or safe travel.',
)


class RoutingService:
    def __init__(
        self, primary_provider: RoutingProvider, fallback_provider: RoutingProvider | None
    ) -> None:
        self._primary_provider = primary_provider
        self._fallback_provider = fallback_provider

    def plan_routes(self, request: RouteRequest) -> RoutePlan:
        provider_routes = self._find_provider_routes(request)
        routes = remove_duplicate_routes(select_domestic_routes(provider_routes.routes))
        routes = routes[:REQUESTED_ROUTE_COUNT]
        return RoutePlan(
            provider=provider_routes.provider,
            truck=request.truck,
            routes=routes,
            requested_route_count=REQUESTED_ROUTE_COUNT,
            explanation=explain_route_count(len(routes)),
            notices=PLANNING_NOTICES + provider_routes.notices,
            attributions=provider_routes.attributions,
        )

    def _find_provider_routes(self, request: RouteRequest) -> ProviderRoutes:
        fallback_provider = self._fallback_provider
        return call_with_fallback(
            lambda: self._primary_provider.find_routes(request, REQUESTED_ROUTE_COUNT),
            fallback_provider
            and (lambda: fallback_provider.find_routes(request, REQUESTED_ROUTE_COUNT)),
        )


def select_domestic_routes(routes: tuple[Route, ...]) -> tuple[Route, ...]:
    if not routes:
        raise RouteNotFoundError()
    domestic_routes = tuple(
        route for route in routes if route.country_codes <= SUPPORTED_COUNTRY_CODES
    )
    if not domestic_routes:
        raise UnsupportedTripAreaError()
    return domestic_routes


def explain_route_count(route_count: int) -> str | None:
    if route_count >= REQUESTED_ROUTE_COUNT:
        return None
    return (
        f'The routing provider supplied {route_count} distinct truck route(s) '
        f'instead of the {REQUESTED_ROUTE_COUNT} requested.'
    )
