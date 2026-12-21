from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.apps.trip_planning.dependencies import get_trip_planning_service
from src.apps.trip_planning.serializers.trip_plan_serializer import TripPlanSerializer
from src.apps.trip_planning.serializers.trip_request_serializer import TripRequestSerializer
from src.common.responses import success_response


class TripPlanController(APIView):
    throttle_scope = 'trip_planning'

    def post(self, request: Request) -> Response:
        request_serializer = TripRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)

        trip_plan = get_trip_planning_service().plan_trip(request_serializer.to_trip_request())
        return success_response(TripPlanSerializer(trip_plan).data, 'Trip planned successfully')
