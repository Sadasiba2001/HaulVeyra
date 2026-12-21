from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from config.env_config import get_environment_settings
from src.apps.trip_planning.dependencies import get_weather_timeline_service
from src.apps.trip_planning.serializers.weather_timeline_serializer import (
    TimelineRequestSerializer,
    WeatherTimelineSerializer,
)
from src.apps.trip_planning.services.timeline_token import read_timeline_token
from src.common.responses import success_response


class WeatherTimelineController(APIView):
    throttle_scope = 'weather_timeline'

    def post(self, request: Request) -> Response:
        request_serializer = TimelineRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)

        source = read_timeline_token(
            request_serializer.validated_data['timeline_token'],
            get_environment_settings().timeline_token_ttl_seconds,
        )
        timeline = get_weather_timeline_service().build_timeline(source)
        return success_response(
            WeatherTimelineSerializer(timeline).data, 'Weather timeline retrieved successfully'
        )
