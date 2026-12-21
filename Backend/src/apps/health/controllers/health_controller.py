from dataclasses import asdict

from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.apps.health.services.health_service import get_service_health
from src.common.responses import success_response


class HealthController(APIView):
    def get(self, request: Request) -> Response:
        return success_response(asdict(get_service_health()), 'Service is healthy')
