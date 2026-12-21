from rest_framework import serializers


class LocationSerializer(serializers.Serializer):
    name = serializers.CharField()
    formatted_address = serializers.CharField()
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    city = serializers.CharField()
    district = serializers.CharField()
    state = serializers.CharField()
    postcode = serializers.CharField()
    country = serializers.CharField()
    country_code = serializers.CharField()
    timezone = serializers.CharField()
    type = serializers.CharField()


class SuggestedLocationSerializer(LocationSerializer):
    match = serializers.CharField()
