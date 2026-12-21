from datetime import timedelta
from itertools import pairwise

from django.test import SimpleTestCase

from src.apps.checkpoints.entities import TimingMethod
from src.apps.checkpoints.exceptions import InvalidRouteGeometryError, UnsupportedIntervalError
from src.apps.checkpoints.services.checkpoint_generator import generate_checkpoints
from src.apps.routing.entities import Route, RouteTimingPoint
from src.apps.routing.tests.factories import DEPARTURE_TIME, create_route
from src.common.geography.distance import calculate_distance_meters
from src.common.geography.polyline import Coordinate
from src.common.units import METERS_PER_MILE


def create_measured_route(
    miles: float,
    hours: float = 2,
    timing: tuple[tuple[int, float], ...] = (),
    coordinates: tuple[Coordinate, ...] | None = None,
) -> Route:
    points = coordinates or tuple((40 + index / 100, -90) for index in range(101))
    return create_route(
        points,
        distance_meters=miles * METERS_PER_MILE,
        duration_seconds=hours * 3600,
        arrival_time=DEPARTURE_TIME + timedelta(hours=hours),
        timing_points=tuple(
            RouteTimingPoint(index, 0, elapsed_hours * 3600) for index, elapsed_hours in timing
        ),
    )


class CheckpointGeneratorTests(SimpleTestCase):
    def test_supports_every_interval(self) -> None:
        expected_distances = {
            10: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 105],
            25: [0, 25, 50, 75, 100, 105],
            50: [0, 50, 100, 105],
        }

        for interval, distances in expected_distances.items():
            with self.subTest(interval=interval):
                checkpoints = generate_checkpoints(create_measured_route(105), 'route-1', interval)
                self.assertEqual([point.distance_miles for point in checkpoints], distances)

    def test_uses_25_miles_by_default(self) -> None:
        checkpoints = generate_checkpoints(create_measured_route(60), 'route-1')

        self.assertEqual([point.distance_miles for point in checkpoints], [0, 25, 50, 60])

    def test_rejects_unsupported_interval(self) -> None:
        for interval in (0, -10, 15, 100):
            with self.subTest(interval=interval), self.assertRaises(UnsupportedIntervalError):
                generate_checkpoints(create_measured_route(100), 'route-1', interval)

    def test_identifies_and_orders_checkpoints(self) -> None:
        checkpoints = generate_checkpoints(create_measured_route(60), 'route-2')

        self.assertEqual([point.sequence for point in checkpoints], [1, 2, 3, 4])
        self.assertEqual(checkpoints[0].id, 'route-2-checkpoint-1')
        self.assertEqual(len({point.id for point in checkpoints}), 4)

    def test_includes_exact_origin_and_destination(self) -> None:
        route = create_measured_route(105, hours=2)

        first, *_, last = generate_checkpoints(route, 'route-1')

        self.assertEqual(first.coordinate, route.geometry.coordinates[0])
        self.assertEqual(last.coordinate, route.geometry.coordinates[-1])
        self.assertEqual(first.arrival_time, DEPARTURE_TIME)
        self.assertEqual(last.arrival_time, route.arrival_time)

    def test_short_route_has_only_origin_and_destination(self) -> None:
        checkpoints = generate_checkpoints(create_measured_route(4), 'route-1', 10)

        self.assertEqual([point.distance_miles for point in checkpoints], [0, 4])

    def test_does_not_duplicate_checkpoint_at_destination(self) -> None:
        for miles in (50, 50.0001, 50.05):
            with self.subTest(miles=miles):
                checkpoints = generate_checkpoints(create_measured_route(miles), 'route-1')
                self.assertEqual(len(checkpoints), 3)

    def test_handles_long_route(self) -> None:
        coordinates = tuple((47 - index / 1000, -122 + index / 500) for index in range(20_000))
        checkpoints = generate_checkpoints(
            create_measured_route(3300, 55, coordinates=coordinates), 'route-1', 10
        )

        self.assertEqual(len(checkpoints), 331)
        self.assertTrue(
            all(start.arrival_time < end.arrival_time for start, end in pairwise(checkpoints))
        )

    def test_follows_route_geometry(self) -> None:
        corner = (41.0, -90.0)
        coordinates = ((40.0, -90.0), corner, (41.0, -88.0))
        length = sum(calculate_distance_meters(*edge) for edge in pairwise(coordinates))
        route = create_measured_route(length / METERS_PER_MILE, coordinates=coordinates)

        checkpoints = generate_checkpoints(route, 'route-1', 10)

        for checkpoint in checkpoints:
            with self.subTest(sequence=checkpoint.sequence):
                on_first_edge = checkpoint.longitude == -90.0
                on_second_edge = checkpoint.latitude == 41.0
                self.assertTrue(on_first_edge or on_second_edge)
        for start, end in pairwise(checkpoints[:6]):
            distance = calculate_distance_meters(start.coordinate, end.coordinate)
            self.assertAlmostEqual(distance / METERS_PER_MILE, 10, places=2)

    def test_interpolates_provider_timing_without_constant_speed(self) -> None:
        route = create_measured_route(100, hours=4, timing=((0, 0), (50, 1), (100, 4)))

        checkpoints = generate_checkpoints(route, 'route-1')

        self.assertEqual(
            [point.elapsed_seconds for point in checkpoints], [0, 1800, 3600, 9000, 14400]
        )
        self.assertEqual(
            [point.timing_method for point in checkpoints],
            [
                TimingMethod.PROVIDER,
                TimingMethod.INTERPOLATED,
                TimingMethod.PROVIDER,
                TimingMethod.INTERPOLATED,
                TimingMethod.PROVIDER,
            ],
        )

    def test_marks_timing_as_estimated_when_only_totals_are_known(self) -> None:
        for timing in ((), ((0, 0),), ((0, 0), (100, 2))):
            with self.subTest(timing=timing):
                checkpoints = generate_checkpoints(
                    create_measured_route(100, timing=timing), 'route-1', 50
                )
                self.assertEqual(
                    [point.timing_method for point in checkpoints],
                    [TimingMethod.PROVIDER, TimingMethod.ESTIMATED, TimingMethod.PROVIDER],
                )
                self.assertEqual(checkpoints[1].elapsed_seconds, 3600)

    def test_estimates_only_the_part_without_provider_timing(self) -> None:
        route = create_measured_route(100, hours=4, timing=((0, 0), (50, 1)))

        checkpoints = generate_checkpoints(route, 'route-1')

        self.assertEqual(checkpoints[1].timing_method, TimingMethod.INTERPOLATED)
        self.assertEqual(checkpoints[3].timing_method, TimingMethod.ESTIMATED)

    def test_ignores_inconsistent_timing_points(self) -> None:
        for elapsed_hours in (-1, 9, float('nan')):
            with self.subTest(elapsed_hours=elapsed_hours):
                route = create_measured_route(100, hours=4, timing=((0, 0), (50, elapsed_hours)))
                checkpoints = generate_checkpoints(route, 'route-1', 50)
                self.assertEqual(checkpoints[1].elapsed_seconds, 7200)
                self.assertEqual(checkpoints[1].timing_method, TimingMethod.ESTIMATED)

    def test_handles_duplicate_points(self) -> None:
        coordinates = ((40.0, -90.0),) * 3 + ((40.5, -90.0),) * 3 + ((41.0, -90.0),) * 3
        route = create_measured_route(
            100, coordinates=coordinates, timing=((0, 0), (3, 1), (8, 2))
        )

        checkpoints = generate_checkpoints(route, 'route-1')

        self.assertEqual([point.distance_miles for point in checkpoints], [0, 25, 50, 75, 100])
        self.assertAlmostEqual(checkpoints[2].latitude, 40.5, places=5)

    def test_rejects_malformed_geometry(self) -> None:
        cases = {
            'no length': ((40.0, -90.0), (40.0, -90.0)),
            'latitude out of range': ((40.0, -90.0), (95.0, -90.0)),
            'not a number': ((40.0, -90.0), (float('nan'), -90.0)),
        }

        for name, coordinates in cases.items():
            with self.subTest(name=name), self.assertRaises(InvalidRouteGeometryError):
                generate_checkpoints(create_measured_route(10, coordinates=coordinates), 'route-1')
        with self.assertRaises(InvalidRouteGeometryError):
            generate_checkpoints(create_measured_route(0), 'route-1')

    def test_preserves_utc(self) -> None:
        checkpoints = generate_checkpoints(create_measured_route(60), 'route-1')

        self.assertTrue(
            all(point.arrival_time.utcoffset() == timedelta(0) for point in checkpoints)
        )
