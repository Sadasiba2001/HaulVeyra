from collections.abc import Sequence
from typing import Protocol

from src.apps.weather.entities import ForecastWindow, HourlyForecast
from src.common.attribution import Attribution
from src.common.geography.polyline import Coordinate


class WeatherProvider(Protocol):
    name: str
    attribution: Attribution

    def get_forecasts(
        self, locations: Sequence[Coordinate], window: ForecastWindow
    ) -> tuple[HourlyForecast, ...]: ...
