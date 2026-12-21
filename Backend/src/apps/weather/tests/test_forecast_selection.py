from datetime import UTC, datetime, timedelta, timezone

from django.test import SimpleTestCase

from src.apps.weather.entities import WeatherIssue, WeatherStatus
from src.apps.weather.services.forecast_selection import select_arrival_weather
from src.apps.weather.tests.factories import HOUR_COUNT, create_forecast


class ForecastSelectionTests(SimpleTestCase):
    def test_matches_instant_and_preceding_hour_values(self) -> None:
        weather = select_arrival_weather(
            create_forecast(), datetime(2026, 1, 31, 14, 20, tzinfo=UTC)
        )

        self.assertEqual(weather.status, WeatherStatus.AVAILABLE)
        self.assertIsNone(weather.issue)
        self.assertEqual(weather.wind_speed_mph, 14)
        self.assertEqual(weather.wind_gust_mph, 115)
        self.assertEqual(weather.rain_in_per_hour, 0.65)
        self.assertEqual(weather.snowfall_in_per_hour, 1.5)
        self.assertEqual(weather.wind_forecast_time, datetime(2026, 1, 31, 14, tzinfo=UTC))
        self.assertEqual(
            weather.precipitation_period_start, datetime(2026, 1, 31, 14, tzinfo=UTC)
        )
        self.assertEqual(
            weather.precipitation_period_end, datetime(2026, 1, 31, 15, tzinfo=UTC)
        )

    def test_hour_boundaries(self) -> None:
        cases = (
            (datetime(2026, 1, 31, 14, 0, tzinfo=UTC), 14, 1.5),
            (datetime(2026, 1, 31, 14, 29, 59, tzinfo=UTC), 14, 1.5),
            (datetime(2026, 1, 31, 14, 30, tzinfo=UTC), 15, 1.5),
            (datetime(2026, 1, 31, 14, 59, 59, tzinfo=UTC), 15, 1.5),
            (datetime(2026, 1, 31, 15, 0, tzinfo=UTC), 15, 1.6),
            (datetime(2026, 1, 31, 23, 45, tzinfo=UTC), 24, 2.4),
        )

        for arrival_time, wind_speed, snowfall in cases:
            with self.subTest(arrival_time=arrival_time):
                weather = select_arrival_weather(create_forecast(), arrival_time)
                self.assertEqual(weather.wind_speed_mph, wind_speed)
                self.assertEqual(weather.snowfall_in_per_hour, snowfall)

    def test_converts_other_timezones_to_utc(self) -> None:
        for offset in (timedelta(hours=-6), timedelta(hours=5, minutes=30)):
            with self.subTest(offset=offset):
                arrival_time = datetime(2026, 1, 31, 14, 20, tzinfo=UTC)
                weather = select_arrival_weather(
                    create_forecast(), arrival_time.astimezone(timezone(offset))
                )
                self.assertEqual(weather.wind_speed_mph, 14)
                self.assertEqual(weather.snowfall_in_per_hour, 1.5)

    def test_reports_arrival_outside_forecast(self) -> None:
        for arrival_time in (
            datetime(2026, 1, 30, 12, tzinfo=UTC),
            datetime(2026, 2, 3, 12, tzinfo=UTC),
        ):
            with self.subTest(arrival_time=arrival_time):
                weather = select_arrival_weather(create_forecast(), arrival_time)
                self.assertEqual(weather.status, WeatherStatus.UNAVAILABLE)
                self.assertEqual(weather.issue, WeatherIssue.OUTSIDE_FORECAST_RANGE)
                self.assertIsNone(weather.wind_speed_mph)
                self.assertIsNone(weather.rain_in_per_hour)

    def test_reports_partial_coverage_at_forecast_end(self) -> None:
        weather = select_arrival_weather(
            create_forecast(), datetime(2026, 2, 2, 23, 10, tzinfo=UTC)
        )

        self.assertEqual(weather.status, WeatherStatus.PARTIAL)
        self.assertEqual(weather.issue, WeatherIssue.OUTSIDE_FORECAST_RANGE)
        self.assertEqual(weather.wind_speed_mph, 71)
        self.assertIsNone(weather.snowfall_in_per_hour)

    def test_missing_rain_component_is_not_treated_as_dry(self) -> None:
        missing = (None,) * HOUR_COUNT

        for overrides in ({'rain_in': missing}, {'showers_in': missing}):
            with self.subTest(overrides=list(overrides)):
                weather = select_arrival_weather(
                    create_forecast(**overrides), datetime(2026, 1, 31, 14, tzinfo=UTC)
                )
                self.assertIsNone(weather.rain_in_per_hour)
                self.assertEqual(weather.status, WeatherStatus.PARTIAL)
                self.assertEqual(weather.issue, WeatherIssue.MISSING_VALUES)

    def test_missing_gusts_do_not_reduce_completeness(self) -> None:
        weather = select_arrival_weather(
            create_forecast(wind_gust_mph=(None,) * HOUR_COUNT),
            datetime(2026, 1, 31, 14, tzinfo=UTC),
        )

        self.assertEqual(weather.status, WeatherStatus.AVAILABLE)
        self.assertIsNone(weather.wind_gust_mph)

    def test_combined_rain_has_no_floating_point_error(self) -> None:
        forecast = create_forecast(rain_in=(0.01,) * HOUR_COUNT, showers_in=(0.09,) * HOUR_COUNT)

        weather = select_arrival_weather(forecast, datetime(2026, 1, 31, 14, tzinfo=UTC))

        self.assertEqual(weather.rain_in_per_hour, 0.1)
