from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from src.apps.weather.entities import (
    ArrivalWeather,
    ForecastWindow,
    HourlyForecast,
    WeatherStatus,
)
from src.common.attribution import Attribution
from src.common.geography.polyline import Coordinate

FORECAST_START = datetime(2026, 1, 31, tzinfo=UTC)
RETRIEVED_AT = datetime(2026, 1, 30, 12, tzinfo=UTC)
HOUR_COUNT = 72


def create_forecast(**overrides: Any) -> HourlyForecast:
    values = {
        'start_time': FORECAST_START,
        'retrieved_at': RETRIEVED_AT,
        'grid_location': (40.01, -90.02),
        'wind_speed_mph': tuple(float(hour) for hour in range(HOUR_COUNT)),
        'wind_gust_mph': tuple(float(hour + 100) for hour in range(HOUR_COUNT)),
        'rain_in': tuple(hour / 100 for hour in range(HOUR_COUNT)),
        'showers_in': (0.5,) * HOUR_COUNT,
        'snowfall_in': tuple(hour / 10 for hour in range(HOUR_COUNT)),
    }
    return HourlyForecast(**(values | overrides))


def create_arrival_weather(**overrides: Any) -> ArrivalWeather:
    values = {
        'status': WeatherStatus.AVAILABLE,
        'wind_speed_mph': 10.0,
        'wind_gust_mph': 15.0,
        'rain_in_per_hour': 0.0,
        'snowfall_in_per_hour': 0.0,
    }
    return ArrivalWeather(**(values | overrides))


class FakeWeatherProvider:
    name = 'fake'
    attribution = Attribution('Fake weather', 'https://weather.example.com/')

    def __init__(
        self, failures: Sequence[Exception | None] = (), **forecast_overrides: Any
    ) -> None:
        self.batches: list[Sequence[Coordinate]] = []
        self.windows: list[ForecastWindow] = []
        self._failures = list(failures)
        self._forecast_overrides = forecast_overrides

    def get_forecasts(
        self, locations: Sequence[Coordinate], window: ForecastWindow
    ) -> tuple[HourlyForecast, ...]:
        self.batches.append(locations)
        self.windows.append(window)
        failure = self._failures.pop(0) if self._failures else None
        if failure:
            raise failure
        return tuple(create_forecast(**self._forecast_overrides) for _ in locations)
