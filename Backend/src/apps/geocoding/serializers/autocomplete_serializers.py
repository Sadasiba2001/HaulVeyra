from rest_framework import serializers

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


class LocationSerializer(serializers.Serializer):
    name = serializers.CharField()
    formatted_address = serializers.CharField()
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    city = serializers.CharField()
    state = serializers.CharField()
    country = serializers.CharField()
    timezone = serializers.CharField()


class LocationSearchResultSerializer(serializers.Serializer):
    provider = serializers.CharField()
    locations = LocationSerializer(many=True)
    attributions = AttributionSerializer(many=True)
