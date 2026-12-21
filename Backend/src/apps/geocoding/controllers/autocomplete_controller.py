from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.apps.geocoding.dependencies import get_geocoding_service
from src.apps.geocoding.serializers.autocomplete_serializers import (
    AutocompleteQuerySerializer,
    LocationSearchResultSerializer,
)
from src.common.responses import success_response


class AutocompleteController(APIView):
    throttle_scope = 'geocoding'

    def get(self, request: Request) -> Response:
        query_serializer = AutocompleteQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)

        result = get_geocoding_service().autocomplete(**query_serializer.validated_data)
        return success_response(
            LocationSearchResultSerializer(result).data, 'Locations retrieved successfully'
        )
