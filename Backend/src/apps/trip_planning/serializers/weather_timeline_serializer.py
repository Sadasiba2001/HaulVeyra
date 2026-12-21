from typing import Any

from rest_framework import serializers

from src.apps.trip_planning.entities import CorridorSample
from src.apps.trip_planning.serializers.forecast_freshness_serializer import (
    ForecastFreshnessSerializer,
)
from src.common.geography.polyline import Coordinate
from src.common.serializers import AttributionSerializer

MAXIMUM_TOKEN_LENGTH = 200_000


class TimelineRequestSerializer(serializers.Serializer):
    timeline_token = serializers.CharField(max_length=MAXIMUM_TOKEN_LENGTH)


class TimelineTripSerializer(serializers.Serializer):
    departure_time = serializers.DateTimeField()
    cargo_weight_lb = serializers.FloatField()
    checkpoint_interval_miles = serializers.IntegerField()


class TimelineHourSerializer(serializers.Serializer):
    offset_hours = serializers.IntegerField(source='hour.offset_hours')
    time = serializers.DateTimeField(source='hour.time')
    wind_forecast_time = serializers.DateTimeField(source='hour.moment.wind_forecast_time')
    precipitation_period_start = serializers.DateTimeField(
        source='hour.moment.precipitation_period_start'
    )
    precipitation_period_end = serializers.DateTimeField(
        source='hour.moment.precipitation_period_end'
    )
    coverage_percent = serializers.FloatField()


class CorridorFeatureSerializer(serializers.BaseSerializer):
    def to_representation(self, instance: CorridorSample) -> dict[str, Any]:
        grid_location = instance.forecast_grid_location
        return {
            'type': 'Feature',
            'id': instance.id,
            'geometry': {'type': 'Point', 'coordinates': to_position(instance.location)},
            'properties': {
                'route_ids': instance.route_ids,
                'checkpoint_ids': instance.checkpoint_ids,
                'forecast_grid_position': to_position(grid_location) if grid_location else None,
                'issues': instance.issues,
                'wind_speed_mph': [item.wind_speed_mph for item in instance.weather],
                'wind_gust_mph': [item.wind_gust_mph for item in instance.weather],
                'rain_in_per_hour': [item.rain_in_per_hour for item in instance.weather],
                'snowfall_in_per_hour': [item.snowfall_in_per_hour for item in instance.weather],
                'risk_levels': instance.risk_levels,
            },
        }


class CorridorField(serializers.Field):
    def to_representation(self, value: tuple[CorridorSample, ...]) -> dict[str, Any]:
        return {
            'type': 'FeatureCollection',
            'features': CorridorFeatureSerializer(value, many=True).data,
        }


class WeatherTimelineSerializer(serializers.Serializer):
    trip = TimelineTripSerializer(source='source')
    weather_provider = serializers.CharField()
    hours = TimelineHourSerializer(many=True)
    corridor = CorridorField(source='samples')
    coverage_percent = serializers.FloatField()
    forecast_freshness = ForecastFreshnessSerializer(source='freshness')
    limitations = serializers.ListField(child=serializers.CharField())
    attributions = AttributionSerializer(many=True)


def to_position(coordinate: Coordinate) -> list[float]:
    latitude, longitude = coordinate
    return [longitude, latitude]
