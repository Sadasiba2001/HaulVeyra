from collections import Counter
from collections.abc import Iterable, Sequence
from datetime import UTC, datetime, time, timedelta

from src.apps.weather.entities import (
    HOUR,
    ArrivalPoint,
    ArrivalWeather,
    ForecastFreshness,
    ForecastWindow,
    LocationWeather,
    TimelineHour,
    WeatherReport,
    WeatherStatus,
    WeatherTimelineReport,
)
from src.apps.weather.interfaces.weather_provider import WeatherProvider
from src.apps.weather.services.forecast_loader import ForecastLoader, LoadedForecasts
from src.apps.weather.services.forecast_selection import (
    get_forecast_moment,
    select_arrival_weather,
    select_weather,
)
from src.common.geography.polyline import Coordinate

FORECAST_GRID_DECIMAL_PLACES = 2
TIMELINE_HOURS = 48
TIMELINE_DURATION = timedelta(hours=TIMELINE_HOURS)
FORECAST_LIMITATIONS = (
    'Rain and snowfall are hourly totals, so short intense bursts may not be visible.',
    'Wind gusts are shown for information and do not change the risk level.',
)


class WeatherService:
    def __init__(self, provider: WeatherProvider, forecast_loader: ForecastLoader) -> None:
        self._provider = provider
        self._forecast_loader = forecast_loader

    def get_arrival_weather(self, points: Sequence[ArrivalPoint]) -> WeatherReport:
        arrivals: tuple[ArrivalWeather, ...] = ()
        if points:
            loaded = self._forecast_loader.load(
                (to_forecast_location(point.coordinate) for point in points),
                build_forecast_window([point.arrival_time for point in points]),
            )
            arrivals = tuple(resolve_arrival_weather(point, loaded) for point in points)
        return WeatherReport(
            provider=self._provider.name,
            arrivals=arrivals,
            freshness=get_freshness(arrivals),
            warnings=explain_issues(arrivals),
            limitations=FORECAST_LIMITATIONS,
            attributions=(self._provider.attribution,),
        )

    def get_timeline(
        self, coordinates: Iterable[Coordinate], start_time: datetime
    ) -> WeatherTimelineReport:
        hours = build_timeline_hours(start_time)
        distinct_locations = tuple(dict.fromkeys(map(to_forecast_location, coordinates)))
        loaded = self._forecast_loader.load(
            distinct_locations, build_forecast_window([start_time, hours[-1].time])
        )
        locations = tuple(
            build_location_weather(location, hours, loaded) for location in distinct_locations
        )
        return WeatherTimelineReport(
            provider=self._provider.name,
            hours=hours,
            locations=locations,
            freshness=get_freshness(location.hourly_weather[0] for location in locations),
            limitations=FORECAST_LIMITATIONS,
            attributions=(self._provider.attribution,),
        )


def to_forecast_location(coordinate: Coordinate) -> Coordinate:
    latitude, longitude = coordinate
    return (
        round(latitude, FORECAST_GRID_DECIMAL_PLACES),
        round(longitude, FORECAST_GRID_DECIMAL_PLACES),
    )


def build_forecast_window(arrival_times: Sequence[datetime]) -> ForecastWindow:
    first_arrival = min(arrival_times).astimezone(UTC)
    last_arrival = max(arrival_times).astimezone(UTC)
    last_needed_time = max(last_arrival, first_arrival + TIMELINE_DURATION) + HOUR
    return ForecastWindow(
        start=datetime.combine(first_arrival, time.min, UTC),
        end=datetime.combine(last_needed_time, time(23), UTC),
    )


def resolve_arrival_weather(point: ArrivalPoint, loaded: LoadedForecasts) -> ArrivalWeather:
    location = to_forecast_location(point.coordinate)
    forecast = loaded.forecasts.get(location)
    if forecast is None:
        return ArrivalWeather(WeatherStatus.UNAVAILABLE, loaded.issues[location])
    return select_arrival_weather(forecast, point.arrival_time)


def build_timeline_hours(start_time: datetime) -> tuple[TimelineHour, ...]:
    times = [start_time + offset * HOUR for offset in range(TIMELINE_HOURS + 1)]
    return tuple(
        TimelineHour(offset, time, get_forecast_moment(time)) for offset, time in enumerate(times)
    )


def build_location_weather(
    location: Coordinate, hours: Sequence[TimelineHour], loaded: LoadedForecasts
) -> LocationWeather:
    forecast = loaded.forecasts.get(location)
    if forecast is None:
        unavailable = ArrivalWeather(WeatherStatus.UNAVAILABLE, loaded.issues[location])
        return LocationWeather(location, None, (unavailable,) * len(hours))
    return LocationWeather(
        location,
        forecast.grid_location,
        tuple(select_weather(forecast, hour.moment) for hour in hours),
    )


def get_freshness(weather: Iterable[ArrivalWeather]) -> ForecastFreshness | None:
    retrieval_times = [item.retrieved_at for item in weather if item.retrieved_at]
    if not retrieval_times:
        return None
    return ForecastFreshness(min(retrieval_times), max(retrieval_times))


def explain_issues(arrivals: Sequence[ArrivalWeather]) -> tuple[str, ...]:
    issue_counts = Counter(arrival.issue for arrival in arrivals if arrival.issue)
    return tuple(
        f'Weather is missing or incomplete for {count} checkpoint(s): '
        f'{issue.explanation}.'
        for issue, count in issue_counts.items()
    )
