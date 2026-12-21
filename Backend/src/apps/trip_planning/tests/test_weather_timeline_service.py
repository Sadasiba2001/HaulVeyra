from datetime import timedelta
from typing import Any

from django.test import SimpleTestCase

from src.apps.risk.entities import RiskLevel
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.routing.tests.factories import DEPARTURE_TIME
from src.apps.trip_planning.entities import TimelineSource, WeatherTimeline
from src.apps.trip_planning.services.weather_timeline_service import WeatherTimelineService
from src.apps.trip_planning.tests.factories import CALM_WEATHER, create_weather_service
from src.apps.weather.entities import WeatherIssue
from src.apps.weather.tests.factories import HOUR_COUNT, RETRIEVED_AT, FakeWeatherProvider
from src.common.exceptions import ExternalServiceTimeoutError

RISING_WIND = tuple(float(hour) for hour in range(HOUR_COUNT))


def create_source(**overrides: Any) -> TimelineSource:
    values = {
        'departure_time': DEPARTURE_TIME,
        'cargo_weight_lb': 20_000,
        'checkpoint_interval_miles': 25,
        'route_coordinates': {
            'route-1': ((40.0, -90.0), (40.5, -90.0), (41.0, -90.0)),
            'route-2': ((40.0, -90.0), (40.5, -91.0), (41.0, -90.0)),
        },
    }
    return TimelineSource(**(values | overrides))


def build_timeline(
    source: TimelineSource,
    provider: FakeWeatherProvider,
    locations_per_minute: int = 600,
) -> WeatherTimeline:
    service = WeatherTimelineService(
        create_weather_service(provider, locations_per_minute), RiskEngine(), 60
    )
    return service.build_timeline(source)


class WeatherTimelineServiceTests(SimpleTestCase):
    def test_covers_every_hour_from_0_to_48(self) -> None:
        timeline = build_timeline(create_source(), FakeWeatherProvider(**CALM_WEATHER))

        self.assertEqual(
            [item.hour.offset_hours for item in timeline.hours], list(range(49))
        )
        self.assertEqual(timeline.hours[0].hour.time, DEPARTURE_TIME)
        self.assertEqual(timeline.hours[48].hour.time, DEPARTURE_TIME + timedelta(hours=48))
        self.assertTrue(all(len(sample.weather) == 49 for sample in timeline.samples))
        self.assertEqual(timeline.coverage_percent, 100)
        self.assertEqual(timeline.freshness.oldest_retrieved_at, RETRIEVED_AT)

    def test_matches_instant_and_preceding_hour_measurements(self) -> None:
        departure_time = DEPARTURE_TIME + timedelta(minutes=40)
        provider = FakeWeatherProvider(
            **CALM_WEATHER | {'wind_speed_mph': RISING_WIND, 'snowfall_in': RISING_WIND}
        )

        timeline = build_timeline(create_source(departure_time=departure_time), provider)

        moment = timeline.hours[2].hour.moment
        weather = timeline.samples[0].weather[2]
        self.assertEqual(moment.wind_forecast_time, DEPARTURE_TIME + timedelta(hours=3))
        self.assertEqual(moment.precipitation_period_start, DEPARTURE_TIME + timedelta(hours=2))
        self.assertEqual(moment.precipitation_period_end, DEPARTURE_TIME + timedelta(hours=3))
        self.assertEqual((weather.wind_speed_mph, weather.snowfall_in_per_hour), (17, 17))

    def test_last_hour_is_covered_for_late_departures(self) -> None:
        provider = FakeWeatherProvider(**CALM_WEATHER)
        departure_time = DEPARTURE_TIME.replace(hour=23, minute=45)

        build_timeline(create_source(departure_time=departure_time), provider)

        self.assertGreaterEqual(
            provider.windows[0].end, departure_time + timedelta(hours=48, minutes=15)
        )

    def test_merges_locations_shared_by_routes(self) -> None:
        provider = FakeWeatherProvider(**CALM_WEATHER)

        timeline = build_timeline(create_source(), provider)

        self.assertEqual(len(timeline.samples), 4)
        self.assertEqual(sum(len(batch) for batch in provider.batches), 4)
        first = timeline.samples[0]
        self.assertEqual(first.location, (40.0, -90.0))
        self.assertEqual(first.route_ids, ('route-1', 'route-2'))
        self.assertEqual(first.checkpoint_ids, ('route-1-checkpoint-1', 'route-2-checkpoint-1'))
        self.assertEqual(first.weather[0].wind_speed_mph, 5)
        self.assertEqual(first.forecast_grid_location, (40.01, -90.02))

    def test_lists_a_route_once_when_its_checkpoints_share_a_location(self) -> None:
        source = create_source(route_coordinates={'route-1': ((40.0, -90.0), (40.001, -90.001))})

        (sample,) = build_timeline(source, FakeWeatherProvider(**CALM_WEATHER)).samples

        self.assertEqual(sample.route_ids, ('route-1',))
        self.assertEqual(sample.checkpoint_ids, ('route-1-checkpoint-1', 'route-1-checkpoint-2'))

    def test_applies_cargo_weight_rules(self) -> None:
        cases = ((30_000, RiskLevel.SEVERE), (30_001, RiskLevel.NO_TRAVEL))

        for cargo_weight, expected_risk in cases:
            with self.subTest(cargo_weight=cargo_weight):
                provider = FakeWeatherProvider(
                    **CALM_WEATHER | {'wind_speed_mph': (50.0,) * HOUR_COUNT}
                )
                timeline = build_timeline(create_source(cargo_weight_lb=cargo_weight), provider)
                self.assertEqual(set(timeline.samples[0].risk_levels), {expected_risk})

    def test_reports_missing_hours_as_unknown(self) -> None:
        wind = tuple(None if hour == 16 else 5.0 for hour in range(HOUR_COUNT))
        provider = FakeWeatherProvider(**CALM_WEATHER | {'wind_speed_mph': wind})

        timeline = build_timeline(create_source(), provider)

        sample = timeline.samples[0]
        self.assertEqual(sample.risk_levels[2], RiskLevel.UNKNOWN)
        self.assertEqual(sample.risk_levels[3], RiskLevel.LOW)
        self.assertIsNone(sample.weather[2].wind_speed_mph)
        self.assertEqual(sample.issues, (WeatherIssue.MISSING_VALUES,))
        self.assertEqual(timeline.hours[2].coverage_percent, 0)
        self.assertEqual(timeline.hours[3].coverage_percent, 100)
        self.assertEqual(timeline.coverage_percent, 98)

    def test_reports_unavailable_weather_as_unknown(self) -> None:
        timeline = build_timeline(
            create_source(), FakeWeatherProvider(failures=[ExternalServiceTimeoutError()])
        )

        self.assertEqual(timeline.coverage_percent, 0)
        self.assertIsNone(timeline.freshness)
        for sample in timeline.samples:
            self.assertEqual(set(sample.risk_levels), {RiskLevel.UNKNOWN})
            self.assertEqual(sample.issues, (WeatherIssue.PROVIDER_UNAVAILABLE,))
            self.assertIsNone(sample.forecast_grid_location)

    def test_reports_partial_coverage_when_quota_runs_out(self) -> None:
        timeline = build_timeline(
            create_source(), FakeWeatherProvider(**CALM_WEATHER), locations_per_minute=3
        )

        self.assertEqual(timeline.coverage_percent, 75)
        self.assertEqual(timeline.samples[-1].issues, (WeatherIssue.QUOTA_EXHAUSTED,))

    def test_explains_that_the_timeline_is_not_a_new_trip(self) -> None:
        timeline = build_timeline(create_source(), FakeWeatherProvider(**CALM_WEATHER))

        self.assertIn('does not recalculate', timeline.limitations[0])
        self.assertIn('sampled only', timeline.limitations[1])
