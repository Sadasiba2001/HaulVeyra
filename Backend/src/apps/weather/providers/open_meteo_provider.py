import math
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, time, timedelta
from typing import Any

from django.utils import timezone

from src.apps.weather.entities import HOUR, ForecastWindow, HourlyForecast, Measurements
from src.common.attribution import Attribution
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError
from src.common.geography.polyline import Coordinate

FORECAST_HORIZON_DAYS = 15
LAST_FORECAST_HOUR = time(23, tzinfo=UTC)
HOUR_FORMAT = '%Y-%m-%dT%H:%M'
EXPECTED_UNITS = {
    'time': 'unixtime',
    'wind_speed_10m': 'mp/h',
    'wind_gusts_10m': 'mp/h',
    'rain': 'inch',
    'showers': 'inch',
    'snowfall': 'inch',
}


class OpenMeteoProvider:
    name = 'open_meteo'
    attribution = Attribution('Weather data by Open-Meteo.com', 'https://open-meteo.com/')

    def __init__(self, http_client: HttpClient, forecast_url: str) -> None:
        self._http_client = http_client
        self._forecast_url = forecast_url

    def get_forecasts(
        self, locations: Sequence[Coordinate], window: ForecastWindow
    ) -> tuple[HourlyForecast, ...]:
        payload = self._http_client.post_form(
            self._forecast_url,
            form=build_request_form(locations, limit_to_horizon(window)),
            is_safe_to_retry=True,
        )
        retrieved_at = timezone.now()
        try:
            location_payloads = payload if isinstance(payload, list) else [payload]
            forecasts = tuple(
                normalize_forecast(location_payload, retrieved_at)
                for location_payload in location_payloads
            )
        except (AttributeError, IndexError, KeyError, OverflowError, TypeError, ValueError):
            raise ExternalServiceError() from None
        if len(forecasts) != len(locations):
            raise ExternalServiceError()
        return forecasts


def limit_to_horizon(window: ForecastWindow) -> ForecastWindow:
    last_day = timezone.now().astimezone(UTC).date() + timedelta(days=FORECAST_HORIZON_DAYS)
    return ForecastWindow(
        window.start, min(window.end, datetime.combine(last_day, LAST_FORECAST_HOUR))
    )


def build_request_form(
    locations: Sequence[Coordinate], window: ForecastWindow
) -> dict[str, str]:
    return {
        'latitude': ','.join(str(latitude) for latitude, _ in locations),
        'longitude': ','.join(str(longitude) for _, longitude in locations),
        'hourly': ','.join(name for name in EXPECTED_UNITS if name != 'time'),
        'wind_speed_unit': 'mph',
        'precipitation_unit': 'inch',
        'timeformat': 'unixtime',
        'timezone': 'GMT',
        'start_hour': window.start.strftime(HOUR_FORMAT),
        'end_hour': window.end.strftime(HOUR_FORMAT),
    }


def normalize_forecast(payload: Mapping[str, Any], retrieved_at: datetime) -> HourlyForecast:
    units, hourly = payload['hourly_units'], payload['hourly']
    if any(units[name] != unit for name, unit in EXPECTED_UNITS.items()):
        raise ValueError('Unexpected measurement units')
    timestamps = hourly['time']
    if len(timestamps) != len(hourly['wind_speed_10m']) or not is_hourly(timestamps):
        raise ValueError('Forecast hours must be consecutive')
    return HourlyForecast(
        start_time=datetime.fromtimestamp(timestamps[0], UTC),
        retrieved_at=retrieved_at,
        grid_location=(float(payload['latitude']), float(payload['longitude'])),
        wind_speed_mph=normalize_series(hourly['wind_speed_10m']),
        wind_gust_mph=normalize_series(hourly['wind_gusts_10m']),
        rain_in=normalize_series(hourly['rain']),
        showers_in=normalize_series(hourly['showers']),
        snowfall_in=normalize_series(hourly['snowfall']),
    )


def is_hourly(timestamps: Sequence[int]) -> bool:
    step = int(HOUR.total_seconds())
    return list(timestamps) == list(
        range(timestamps[0], timestamps[0] + step * len(timestamps), step)
    )


def normalize_series(values: Sequence[Any]) -> Measurements:
    return tuple(normalize_measurement(value) for value in values)


def normalize_measurement(value: Any) -> float | None:
    if not isinstance(value, int | float) or isinstance(value, bool):
        return None
    return float(value) if math.isfinite(value) and value >= 0 else None
