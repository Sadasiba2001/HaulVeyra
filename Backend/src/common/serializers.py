from rest_framework import serializers

from src.common.geography.polyline import Coordinate


class CoordinateField(serializers.Field):
    def to_representation(self, value: Coordinate) -> dict[str, float]:
        latitude, longitude = value
        return {'latitude': latitude, 'longitude': longitude}


class AttributionSerializer(serializers.Serializer):
    text = serializers.CharField()
    url = serializers.URLField()
