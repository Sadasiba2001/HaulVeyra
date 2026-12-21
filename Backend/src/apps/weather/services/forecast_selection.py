from datetime import UTC, datetime, timedelta

from src.apps.weather.entities import (
    HOUR,
    ArrivalWeather,
    ForecastMoment,
    HourlyForecast,
    Measurements,
    WeatherIssue,
    WeatherStatus,
)

HALF_HOUR = timedelta(minutes=30)
PRECIPITATION_DECIMAL_PLACES = 4


def select_arrival_weather(forecast: HourlyForecast, arrival_time: datetime) -> ArrivalWeather:
    return select_weather(forecast, get_forecast_moment(arrival_time))


def get_forecast_moment(time: datetime) -> ForecastMoment:
    period_start = floor_to_hour(time)
    return ForecastMoment(
        wind_forecast_time=floor_to_hour(time + HALF_HOUR),
        precipitation_period_start=period_start,
        precipitation_period_end=period_start + HOUR,
    )


def select_weather(forecast: HourlyForecast, moment: ForecastMoment) -> ArrivalWeather:
    wind_index = forecast.get_hour_index(moment.wind_forecast_time)
    period_index = forecast.get_hour_index(moment.precipitation_period_end)

    wind_speed = get_measurement(forecast.wind_speed_mph, wind_index)
    rain = combine_rain(
        get_measurement(forecast.rain_in, period_index),
        get_measurement(forecast.showers_in, period_index),
    )
    snowfall = get_measurement(forecast.snowfall_in, period_index)
    status = get_status(wind_speed, rain, snowfall)
    return ArrivalWeather(
        status=status,
        issue=get_issue(status, wind_index, period_index),
        wind_speed_mph=wind_speed,
        wind_gust_mph=get_measurement(forecast.wind_gust_mph, period_index),
        rain_in_per_hour=rain,
        snowfall_in_per_hour=snowfall,
        wind_forecast_time=moment.wind_forecast_time,
        precipitation_period_start=moment.precipitation_period_start,
        precipitation_period_end=moment.precipitation_period_end,
        retrieved_at=forecast.retrieved_at,
    )


def floor_to_hour(value: datetime) -> datetime:
    return value.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def get_measurement(series: Measurements, index: int | None) -> float | None:
    return None if index is None else series[index]


def combine_rain(rain: float | None, showers: float | None) -> float | None:
    if rain is None or showers is None:
        return None
    return round(rain + showers, PRECIPITATION_DECIMAL_PLACES)


def get_status(*required_measurements: float | None) -> WeatherStatus:
    missing_count = required_measurements.count(None)
    if missing_count == 0:
        return WeatherStatus.AVAILABLE
    if missing_count == len(required_measurements):
        return WeatherStatus.UNAVAILABLE
    return WeatherStatus.PARTIAL


def get_issue(status: WeatherStatus, *hour_indexes: int | None) -> WeatherIssue | None:
    if status is WeatherStatus.AVAILABLE:
        return None
    if None in hour_indexes:
        return WeatherIssue.OUTSIDE_FORECAST_RANGE
    return WeatherIssue.MISSING_VALUES
