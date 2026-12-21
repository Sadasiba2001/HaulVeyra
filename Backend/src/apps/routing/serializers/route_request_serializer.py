from datetime import UTC, datetime, timedelta
from typing import Any

from django.core.validators import MaxValueValidator
from django.utils import timezone
from rest_framework import serializers

from config.env_config import get_environment_settings
from src.apps.routing.entities import RouteRequest, TruckProfile
from src.common.geography.countries import Country, format_country_names
from src.common.geography.polyline import Coordinate

PLANNING_WINDOW = timedelta(days=10)
PAST_DEPARTURE_TOLERANCE = timedelta(minutes=5)
IDENTICAL_COORDINATE_DECIMAL_PLACES = 5


def get_default_empty_truck_weight() -> float:
    return get_environment_settings().default_empty_truck_weight_lb


def get_maximum_cargo_weight() -> float:
    return get_environment_settings().maximum_cargo_weight_lb


class DepartureTimeField(serializers.DateTimeField):
    default_error_messages = {
        'timezone_required': 'Include a UTC offset, for example 2026-01-31T08:00:00-06:00.',
        'in_past': 'Departure time must not be in the past.',
        'beyond_window': 'Departure time must be within the next {days} days.',
    }

    def enforce_timezone(self, value: datetime) -> datetime:
        if timezone.is_naive(value):
            self.fail('timezone_required')
        return value.astimezone(UTC)

    def to_internal_value(self, value: Any) -> datetime:
        departure_time = super().to_internal_value(value)
        now = timezone.now()
        if departure_time < now - PAST_DEPARTURE_TOLERANCE:
            self.fail('in_past')
        if departure_time > now + PLANNING_WINDOW:
            self.fail('beyond_window', days=PLANNING_WINDOW.days)
        return departure_time


class CoordinatesSerializer(serializers.Serializer):
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)

    def validate(self, attrs: dict[str, float]) -> dict[str, float]:
        if not find_countries(to_coordinate(attrs)):
            names = format_country_names(get_environment_settings().supported_countries)
            raise serializers.ValidationError(f'Location must be within {names}.')
        return attrs


class RouteRequestSerializer(serializers.Serializer):
    origin = CoordinatesSerializer()
    destination = CoordinatesSerializer()
    departure_time = DepartureTimeField()
    cargo_weight_lb = serializers.FloatField(
        min_value=0, validators=[MaxValueValidator(get_maximum_cargo_weight)]
    )
    empty_truck_weight_lb = serializers.FloatField(
        default=get_default_empty_truck_weight, min_value=5_000, max_value=80_000
    )
    truck_height_ft = serializers.FloatField(default=13.5, min_value=6, max_value=20)
    truck_width_ft = serializers.FloatField(default=8.5, min_value=5, max_value=20)
    truck_length_ft = serializers.FloatField(default=70.5, min_value=15, max_value=150)
    axle_count = serializers.IntegerField(default=5, min_value=2, max_value=20)
    axle_weight_lb = serializers.FloatField(default=20_000, min_value=1_000, max_value=50_000)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if round_coordinates(attrs['origin']) == round_coordinates(attrs['destination']):
            raise serializers.ValidationError(
                {'destination': ['Destination must be different from the origin.']}
            )
        if not find_countries(to_coordinate(attrs['origin']), to_coordinate(attrs['destination'])):
            raise serializers.ValidationError(
                {
                    'destination': [
                        'Origin and destination must be in the same country. '
                        'Trips between countries are not supported.'
                    ]
                }
            )
        return attrs

    def to_route_request(self) -> RouteRequest:
        values = self.validated_data
        origin = to_coordinate(values['origin'])
        destination = to_coordinate(values['destination'])
        return RouteRequest(
            origin=origin,
            destination=destination,
            departure_time=values['departure_time'],
            truck=TruckProfile(
                cargo_weight_lb=values['cargo_weight_lb'],
                empty_weight_lb=values['empty_truck_weight_lb'],
                height_ft=values['truck_height_ft'],
                width_ft=values['truck_width_ft'],
                length_ft=values['truck_length_ft'],
                axle_count=values['axle_count'],
                axle_weight_lb=values['axle_weight_lb'],
            ),
            countries=find_countries(origin, destination),
        )


def find_countries(*coordinates: Coordinate) -> tuple[Country, ...]:
    return tuple(
        country
        for country in get_environment_settings().supported_countries
        if all(country.may_contain(coordinate) for coordinate in coordinates)
    )


def to_coordinate(values: dict[str, float]) -> Coordinate:
    return values['latitude'], values['longitude']


def round_coordinates(values: dict[str, float]) -> Coordinate:
    latitude, longitude = to_coordinate(values)
    return (
        round(latitude, IDENTICAL_COORDINATE_DECIMAL_PLACES),
        round(longitude, IDENTICAL_COORDINATE_DECIMAL_PLACES),
    )
