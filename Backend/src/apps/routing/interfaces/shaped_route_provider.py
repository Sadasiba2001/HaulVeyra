from typing import Protocol

from src.apps.routing.entities import ProviderRoutes, RouteRequest, ShapingArea
from src.apps.routing.interfaces.routing_provider import RoutingProvider


class ShapedRouteProvider(RoutingProvider, Protocol):
    def find_route_through(
        self, request: RouteRequest, shaping_area: ShapingArea
    ) -> ProviderRoutes: ...
