from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.apps.geocoding.dependencies import get_geocoding_service
from src.apps.geocoding.serializers.reverse_serializers import (
    ReverseGeocodingQuerySerializer,
    ReverseGeocodingResultSerializer,
)
from src.common.responses import success_response


class ReverseGeocodingController(APIView):
    throttle_scope = 'geocoding'

    def get(self, request: Request) -> Response:
        query_serializer = ReverseGeocodingQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)

        query = query_serializer.validated_data
        result = get_geocoding_service().find_location((query['latitude'], query['longitude']))
        return success_response(
            ReverseGeocodingResultSerializer(result).data, 'Location retrieved successfully'
        )
