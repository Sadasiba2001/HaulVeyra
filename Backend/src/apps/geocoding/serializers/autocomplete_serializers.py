from typing import Any

from rest_framework import serializers

from config.env_config import get_environment_settings
from src.apps.geocoding.serializers.location_serializers import SuggestedLocationSerializer
from src.common.serializers import AttributionSerializer

MINIMUM_QUERY_LENGTH = 3
MAXIMUM_QUERY_LENGTH = 200
DEFAULT_RESULT_LIMIT = 5
MAXIMUM_RESULT_LIMIT = 10


class AutocompleteQuerySerializer(serializers.Serializer):
    query = serializers.CharField(
        min_length=MINIMUM_QUERY_LENGTH, max_length=MAXIMUM_QUERY_LENGTH
    )
    limit = serializers.IntegerField(
        default=DEFAULT_RESULT_LIMIT, min_value=1, max_value=MAXIMUM_RESULT_LIMIT
    )
    country = serializers.CharField(default=None)
    near_latitude = serializers.FloatField(default=None, min_value=-90, max_value=90)
    near_longitude = serializers.FloatField(default=None, min_value=-180, max_value=180)

    def validate_country(self, value: str | None) -> str | None:
        if value is None:
            return None
        country_codes = get_environment_settings().supported_country_codes
        if value.upper() not in country_codes:
            raise serializers.ValidationError(f'Use one of: {", ".join(country_codes)}.')
        return value.upper()

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        latitude, longitude = attrs.pop('near_latitude'), attrs.pop('near_longitude')
        if (latitude is None) != (longitude is None):
            missing_field = 'near_latitude' if latitude is None else 'near_longitude'
            raise serializers.ValidationError(
                {missing_field: ['Send near_latitude and near_longitude together.']}
            )
        return {**attrs, 'near': None if latitude is None else (latitude, longitude)}


class LocationSearchResultSerializer(serializers.Serializer):
    provider = serializers.CharField()
    locations = SuggestedLocationSerializer(many=True)
    missing_house_number = serializers.CharField()
    attributions = AttributionSerializer(many=True)
