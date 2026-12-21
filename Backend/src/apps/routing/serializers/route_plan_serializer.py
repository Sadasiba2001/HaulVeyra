from rest_framework import serializers

from src.common.serializers import AttributionSerializer


class TruckProfileSerializer(serializers.Serializer):
    cargo_weight_lb = serializers.FloatField()
    empty_weight_lb = serializers.FloatField()
    total_weight_lb = serializers.FloatField()
    height_ft = serializers.FloatField()
    width_ft = serializers.FloatField()
    length_ft = serializers.FloatField()
    axle_count = serializers.IntegerField()
    axle_weight_lb = serializers.FloatField()


class RouteGeometrySerializer(serializers.Serializer):
    encoded_polyline = serializers.CharField()
    precision = serializers.IntegerField()


class RouteTimingPointSerializer(serializers.Serializer):
    point_index = serializers.IntegerField()
    distance_miles = serializers.FloatField()
    elapsed_seconds = serializers.FloatField()


class RouteSerializer(serializers.Serializer):
    distance_miles = serializers.FloatField()
    duration_seconds = serializers.FloatField()
    departure_time = serializers.DateTimeField()
    arrival_time = serializers.DateTimeField()
    geometry = RouteGeometrySerializer()
    timing_points = RouteTimingPointSerializer(many=True)


class RoutePlanSerializer(serializers.Serializer):
    provider = serializers.CharField()
    truck = TruckProfileSerializer()
    requested_route_count = serializers.IntegerField()
    routes = RouteSerializer(many=True)
    explanation = serializers.CharField()
    notices = serializers.ListField(child=serializers.CharField())
    attributions = AttributionSerializer(many=True)
