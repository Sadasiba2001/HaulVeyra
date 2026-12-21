from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.apps.routing.dependencies import get_routing_service
from src.apps.routing.serializers.route_plan_serializer import RoutePlanSerializer
from src.apps.routing.serializers.route_request_serializer import RouteRequestSerializer
from src.common.responses import success_response


class RouteController(APIView):
    throttle_scope = 'routing'

    def post(self, request: Request) -> Response:
        request_serializer = RouteRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)

        route_plan = get_routing_service().plan_routes(request_serializer.to_route_request())
        return success_response(
            RoutePlanSerializer(route_plan).data, 'Routes retrieved successfully'
        )
