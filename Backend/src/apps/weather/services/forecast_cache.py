from collections.abc import Iterable, Mapping

from django.core.cache.backends.base import BaseCache

from src.apps.weather.entities import ForecastWindow, HourlyForecast
from src.common.geography.polyline import Coordinate


class ForecastCache:
    def __init__(self, cache: BaseCache, ttl_seconds: int) -> None:
        self._cache = cache
        self._ttl_seconds = ttl_seconds

    def get_many(
        self, locations: Iterable[Coordinate], window: ForecastWindow
    ) -> dict[Coordinate, HourlyForecast]:
        locations_by_key = {build_cache_key(location): location for location in locations}
        entries = self._cache.get_many(locations_by_key)
        return {
            locations_by_key[key]: forecast
            for key, (cached_window, forecast) in entries.items()
            if cached_window.covers(window)
        }

    def set_many(
        self, forecasts: Mapping[Coordinate, HourlyForecast], window: ForecastWindow
    ) -> None:
        self._cache.set_many(
            {
                build_cache_key(location): (window, forecast)
                for location, forecast in forecasts.items()
            },
            self._ttl_seconds,
        )


def build_cache_key(location: Coordinate) -> str:
    latitude, longitude = location
    return f'weather-forecast:{latitude}:{longitude}'
