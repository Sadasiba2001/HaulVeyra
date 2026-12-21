from typing import Protocol

from src.apps.routing.entities import ProviderRoutes, RouteRequest


class RoutingProvider(Protocol):
    def find_routes(self, request: RouteRequest, route_count: int) -> ProviderRoutes: ...
