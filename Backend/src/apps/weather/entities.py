from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum

from src.common.attribution import Attribution
from src.common.geography.polyline import Coordinate

HOUR = timedelta(hours=1)

type Measurements = tuple[float | None, ...]


class WeatherStatus(StrEnum):
    AVAILABLE = 'available'
    PARTIAL = 'partial'
    UNAVAILABLE = 'unavailable'


class WeatherIssue(StrEnum):
    MISSING_VALUES = 'missing_values'
    OUTSIDE_FORECAST_RANGE = 'outside_forecast_range'
    PROVIDER_UNAVAILABLE = 'provider_unavailable'
    QUOTA_EXHAUSTED = 'quota_exhausted'
    TIME_LIMIT_REACHED = 'time_limit_reached'

    @property
    def explanation(self) -> str:
        return ISSUE_EXPLANATIONS[self]


ISSUE_EXPLANATIONS = {
    WeatherIssue.MISSING_VALUES: 'the forecast has missing values',
    WeatherIssue.OUTSIDE_FORECAST_RANGE: 'the arrival time is outside the available forecast',
    WeatherIssue.PROVIDER_UNAVAILABLE: 'the weather provider did not return a usable response',
    WeatherIssue.QUOTA_EXHAUSTED: (
        'the weather request limit was reached; try again later or use a longer interval'
    ),
    WeatherIssue.TIME_LIMIT_REACHED: 'the time limit for planning the trip was reached',
}


@dataclass(frozen=True, slots=True)
class ForecastWindow:
    start: datetime
    end: datetime

    def covers(self, other: 'ForecastWindow') -> bool:
        return self.start <= other.start and other.end <= self.end


@dataclass(frozen=True, slots=True)
class HourlyForecast:
    start_time: datetime
    retrieved_at: datetime
    grid_location: Coordinate
    wind_speed_mph: Measurements
    wind_gust_mph: Measurements
    rain_in: Measurements
    showers_in: Measurements
    snowfall_in: Measurements

    def __post_init__(self) -> None:
        series_lengths = {
            len(series)
            for series in (
                self.wind_speed_mph,
                self.wind_gust_mph,
                self.rain_in,
                self.showers_in,
                self.snowfall_in,
            )
        }
        if len(series_lengths) != 1:
            raise ValueError('Forecast series must have equal lengths')

    def is_complete_for(self, window: ForecastWindow) -> bool:
        required_series = (self.wind_speed_mph, self.rain_in, self.showers_in, self.snowfall_in)
        return (
            self.get_hour_index(window.start) is not None
            and self.get_hour_index(window.end) is not None
            and not any(None in series for series in required_series)
        )

    def get_hour_index(self, forecast_time: datetime) -> int | None:
        index = (forecast_time - self.start_time) // HOUR
        return index if 0 <= index < len(self.wind_speed_mph) else None


@dataclass(frozen=True, slots=True)
class ForecastMoment:
    wind_forecast_time: datetime
    precipitation_period_start: datetime
    precipitation_period_end: datetime


@dataclass(frozen=True, slots=True)
class ForecastFreshness:
    oldest_retrieved_at: datetime
    newest_retrieved_at: datetime


@dataclass(frozen=True, slots=True)
class ArrivalPoint:
    coordinate: Coordinate
    arrival_time: datetime


@dataclass(frozen=True, slots=True)
class ArrivalWeather:
    status: WeatherStatus
    issue: WeatherIssue | None = None
    wind_speed_mph: float | None = None
    wind_gust_mph: float | None = None
    rain_in_per_hour: float | None = None
    snowfall_in_per_hour: float | None = None
    wind_forecast_time: datetime | None = None
    precipitation_period_start: datetime | None = None
    precipitation_period_end: datetime | None = None
    retrieved_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class WeatherReport:
    provider: str
    arrivals: tuple[ArrivalWeather, ...]
    freshness: ForecastFreshness | None
    warnings: tuple[str, ...]
    limitations: tuple[str, ...]
    attributions: tuple[Attribution, ...]


@dataclass(frozen=True, slots=True)
class TimelineHour:
    offset_hours: int
    time: datetime
    moment: ForecastMoment


@dataclass(frozen=True, slots=True)
class LocationWeather:
    location: Coordinate
    grid_location: Coordinate | None
    hourly_weather: tuple[ArrivalWeather, ...]


@dataclass(frozen=True, slots=True)
class WeatherTimelineReport:
    provider: str
    hours: tuple[TimelineHour, ...]
    locations: tuple[LocationWeather, ...]
    freshness: ForecastFreshness | None
    limitations: tuple[str, ...]
    attributions: tuple[Attribution, ...]
