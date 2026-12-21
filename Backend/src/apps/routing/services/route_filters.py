from collections.abc import Iterable
from itertools import groupby

from src.apps.routing.entities import Route
from src.common.geography.countries import Country
from src.common.geography.polyline import Coordinate

DUPLICATE_OVERLAP_RATIO = 0.8
GRID_DECIMAL_PLACES = 2
BACKTRACKING_RATIO = 0.05
MINIMUM_CELLS_BEFORE_RETURN = 20


def select_domestic_routes(
    routes: Iterable[Route], countries: Iterable[Country]
) -> tuple[Route, ...]:
    country_codes = [{country.alpha3_code} for country in countries]
    return tuple(
        route for route in routes if any(route.country_codes <= codes for codes in country_codes)
    )


def remove_duplicate_routes(routes: Iterable[Route]) -> tuple[Route, ...]:
    distinct_routes: list[tuple[Route, set[Coordinate]]] = []
    for route in routes:
        cells = set(get_grid_path(route))
        if all(
            len(cells & accepted_cells) / len(cells) < DUPLICATE_OVERLAP_RATIO
            for _, accepted_cells in distinct_routes
        ):
            distinct_routes.append((route, cells))
    return tuple(route for route, _ in distinct_routes)


def has_backtracking(route: Route) -> bool:
    path = get_grid_path(route)
    first_visits: dict[Coordinate, int] = {}
    returned_count = sum(
        index - first_visits.setdefault(cell, index) > MINIMUM_CELLS_BEFORE_RETURN
        for index, cell in enumerate(path)
    )
    return returned_count / len(path) > BACKTRACKING_RATIO


def get_grid_path(route: Route) -> list[Coordinate]:
    cells = (
        (round(latitude, GRID_DECIMAL_PLACES), round(longitude, GRID_DECIMAL_PLACES))
        for latitude, longitude in route.geometry.coordinates
    )
    return [cell for cell, _ in groupby(cells)]
