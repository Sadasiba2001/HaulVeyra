from collections.abc import Iterable

from src.apps.routing.entities import Route

DUPLICATE_OVERLAP_RATIO = 0.8
GRID_DECIMAL_PLACES = 2


def remove_duplicate_routes(routes: Iterable[Route]) -> tuple[Route, ...]:
    distinct_routes: list[tuple[Route, set[tuple[float, float]]]] = []
    for route in routes:
        cells = get_grid_cells(route)
        if all(
            len(cells & accepted_cells) / len(cells) < DUPLICATE_OVERLAP_RATIO
            for _, accepted_cells in distinct_routes
        ):
            distinct_routes.append((route, cells))
    return tuple(route for route, _ in distinct_routes)


def get_grid_cells(route: Route) -> set[tuple[float, float]]:
    return {
        (round(latitude, GRID_DECIMAL_PLACES), round(longitude, GRID_DECIMAL_PLACES))
        for latitude, longitude in route.geometry.coordinates
    }
