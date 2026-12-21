from bisect import bisect_left
from collections.abc import Sequence
from dataclasses import dataclass

from src.apps.checkpoints.entities import TimingMethod
from src.apps.routing.entities import Route

SAME_POSITION_TOLERANCE_METERS = 1


@dataclass(frozen=True, slots=True)
class TimingAnchor:
    distance_meters: float
    elapsed_seconds: float
    is_provider_timing: bool


class RouteTimeline:
    def __init__(self, route: Route, point_distances: Sequence[float]) -> None:
        self._anchors = build_timing_anchors(route, point_distances)
        self._anchor_distances = [anchor.distance_meters for anchor in self._anchors]

    def get_elapsed_seconds(self, distance_meters: float) -> tuple[float, TimingMethod]:
        end_index = bisect_left(self._anchor_distances, distance_meters, 1, len(self._anchors) - 1)
        start, end = self._anchors[end_index - 1], self._anchors[end_index]
        for anchor in (start, end):
            is_same_position = (
                abs(anchor.distance_meters - distance_meters) <= SAME_POSITION_TOLERANCE_METERS
            )
            if is_same_position and is_known_time(anchor, self._anchors):
                return anchor.elapsed_seconds, TimingMethod.PROVIDER

        fraction = (distance_meters - start.distance_meters) / (
            end.distance_meters - start.distance_meters
        )
        elapsed_seconds = start.elapsed_seconds + fraction * (
            end.elapsed_seconds - start.elapsed_seconds
        )
        has_provider_timing = start.is_provider_timing and end.is_provider_timing
        return (
            elapsed_seconds,
            TimingMethod.INTERPOLATED if has_provider_timing else TimingMethod.ESTIMATED,
        )


def is_known_time(anchor: TimingAnchor, anchors: Sequence[TimingAnchor]) -> bool:
    return anchor.is_provider_timing or anchor is anchors[0] or anchor is anchors[-1]


def build_timing_anchors(
    route: Route, point_distances: Sequence[float]
) -> tuple[TimingAnchor, ...]:
    total_distance = point_distances[-1]
    timing_points = sorted(route.timing_points, key=lambda point: point.point_index)
    intermediate_anchors: list[TimingAnchor] = []
    previous_distance = previous_elapsed = 0.0
    for point in timing_points:
        distance = point_distances[point.point_index]
        is_consistent = previous_elapsed <= point.elapsed_seconds <= route.duration_seconds
        if previous_distance < distance < total_distance and is_consistent:
            intermediate_anchors.append(TimingAnchor(distance, point.elapsed_seconds, True))
            previous_distance, previous_elapsed = distance, point.elapsed_seconds

    timed_distances = {point_distances[point.point_index] for point in timing_points}
    has_intermediate_timing = bool(intermediate_anchors)
    return (
        TimingAnchor(0, 0, has_intermediate_timing),
        *intermediate_anchors,
        TimingAnchor(
            total_distance,
            route.duration_seconds,
            has_intermediate_timing and total_distance in timed_distances,
        ),
    )
