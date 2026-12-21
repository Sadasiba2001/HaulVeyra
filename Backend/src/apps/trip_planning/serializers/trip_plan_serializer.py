from rest_framework import serializers

from src.apps.routing.serializers.route_plan_serializer import (
    RouteGeometrySerializer,
    TruckProfileSerializer,
)
from src.apps.trip_planning.entities import TimelineSource
from src.apps.trip_planning.serializers.forecast_freshness_serializer import (
    ForecastFreshnessSerializer,
)
from src.apps.trip_planning.services.timeline_token import create_timeline_token
from src.common.serializers import AttributionSerializer, CoordinateField


class TimelineTokenField(serializers.Field):
    def to_representation(self, value: TimelineSource) -> str:
        return create_timeline_token(value)


class TripSummarySerializer(serializers.Serializer):
    origin = CoordinateField(source='route_request.origin')
    destination = CoordinateField(source='route_request.destination')
    departure_time = serializers.DateTimeField(source='route_request.departure_time')
    checkpoint_interval_miles = serializers.IntegerField()
    truck = TruckProfileSerializer(source='route_request.truck')


class ArrivalWeatherSerializer(serializers.Serializer):
    status = serializers.CharField()
    issue = serializers.CharField()
    wind_speed_mph = serializers.FloatField()
    wind_gust_mph = serializers.FloatField()
    rain_in_per_hour = serializers.FloatField()
    snowfall_in_per_hour = serializers.FloatField()
    wind_forecast_time = serializers.DateTimeField()
    precipitation_period_start = serializers.DateTimeField()
    precipitation_period_end = serializers.DateTimeField()
    retrieved_at = serializers.DateTimeField()


class HazardAssessmentSerializer(serializers.Serializer):
    hazard = serializers.CharField()
    risk_level = serializers.CharField()
    measurement = serializers.FloatField()
    unit = serializers.CharField()
    is_raised_by_cargo_weight = serializers.BooleanField()


class CheckpointRiskSerializer(serializers.Serializer):
    overall_risk = serializers.CharField()
    cargo_weight_category = serializers.CharField()
    hazards = HazardAssessmentSerializer(many=True)
    primary_hazards = serializers.ListField(child=serializers.CharField())
    triggered_hazards = serializers.ListField(child=serializers.CharField())
    reasons = serializers.ListField(child=serializers.CharField())
    weather_completeness_percent = serializers.FloatField()


class CheckpointSerializer(serializers.Serializer):
    id = serializers.CharField(source='checkpoint.id')
    sequence = serializers.IntegerField(source='checkpoint.sequence')
    latitude = serializers.FloatField(source='checkpoint.latitude')
    longitude = serializers.FloatField(source='checkpoint.longitude')
    distance_miles = serializers.FloatField(source='checkpoint.distance_miles')
    arrival_time = serializers.DateTimeField(source='checkpoint.arrival_time')
    elapsed_seconds = serializers.IntegerField(source='checkpoint.elapsed_seconds')
    timing_method = serializers.CharField(source='checkpoint.timing_method')
    weather = ArrivalWeatherSerializer()
    risk = CheckpointRiskSerializer()


class RiskExposureSerializer(serializers.Serializer):
    risk_level = serializers.CharField()
    checkpoint_count = serializers.IntegerField()
    miles = serializers.FloatField()


class HazardousSectionSerializer(serializers.Serializer):
    risk_level = serializers.CharField()
    hazards = serializers.ListField(child=serializers.CharField())
    start_checkpoint_id = serializers.CharField()
    end_checkpoint_id = serializers.CharField()
    start_mile = serializers.FloatField()
    end_mile = serializers.FloatField()
    length_miles = serializers.FloatField()
    start_time = serializers.DateTimeField()
    end_time = serializers.DateTimeField()


class ExclusionReasonSerializer(serializers.Serializer):
    code = serializers.CharField()
    message = serializers.CharField()
    checkpoint_count = serializers.IntegerField()


class RouteSummarySerializer(serializers.Serializer):
    overall_risk = serializers.CharField()
    eligibility = serializers.CharField()
    exclusion_reasons = ExclusionReasonSerializer(many=True)
    average_risk_score = serializers.FloatField()
    hazardous_miles = serializers.FloatField()
    hazardous_distance_percent = serializers.FloatField()
    primary_hazards = serializers.ListField(child=serializers.CharField())
    risk_distribution = RiskExposureSerializer(many=True)
    hazardous_sections = HazardousSectionSerializer(many=True)
    weather_completeness_percent = serializers.FloatField()
    incomplete_weather_miles = serializers.FloatField()


class RankedRouteSerializer(serializers.Serializer):
    id = serializers.CharField(source='analysis.route_id')
    rank = serializers.IntegerField()
    is_recommended = serializers.BooleanField()
    recommendation_reason = serializers.CharField(source='reason')
    distance_miles = serializers.FloatField(source='analysis.assessment.route.distance_miles')
    duration_seconds = serializers.FloatField(source='analysis.assessment.route.duration_seconds')
    departure_time = serializers.DateTimeField(source='analysis.assessment.route.departure_time')
    arrival_time = serializers.DateTimeField(source='analysis.assessment.route.arrival_time')
    geometry = RouteGeometrySerializer(source='analysis.assessment.route.geometry')
    risk_summary = RouteSummarySerializer(source='analysis.summary')
    checkpoints = CheckpointSerializer(source='analysis.assessment.checkpoints', many=True)


class RecommendationSerializer(serializers.Serializer):
    outcome = serializers.CharField()
    route_id = serializers.CharField(source='recommended_route_id')
    is_provisional = serializers.BooleanField()
    provisional_reason = serializers.CharField()
    explanation = serializers.CharField()


class FailedRouteSerializer(serializers.Serializer):
    route_id = serializers.CharField()
    code = serializers.CharField()
    reason = serializers.CharField()


class TripPlanSerializer(serializers.Serializer):
    trip = TripSummarySerializer(source='request')
    routing_provider = serializers.CharField()
    weather_provider = serializers.CharField()
    requested_route_count = serializers.IntegerField()
    analysis_status = serializers.CharField(source='comparison.analysis_status')
    forecast_freshness = ForecastFreshnessSerializer()
    recommendation = RecommendationSerializer(source='comparison')
    routes = RankedRouteSerializer(source='comparison.routes', many=True)
    failed_routes = FailedRouteSerializer(many=True)
    warnings = serializers.ListField(child=serializers.CharField())
    limitations = serializers.ListField(child=serializers.CharField())
    attributions = AttributionSerializer(many=True)
    timeline_token = TimelineTokenField(source='timeline_source')
