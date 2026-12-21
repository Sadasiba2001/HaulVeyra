from rest_framework import serializers

from src.apps.geocoding.serializers.location_serializers import LocationSerializer
from src.common.serializers import AttributionSerializer


class ReverseGeocodingQuerySerializer(serializers.Serializer):
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)


class NearestAddressSerializer(serializers.Serializer):
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    distance_meters = serializers.FloatField()


class ReverseGeocodingResultSerializer(serializers.Serializer):
    provider = serializers.CharField()
    location = LocationSerializer()
    nearest_address = NearestAddressSerializer()
    attributions = AttributionSerializer(many=True)
