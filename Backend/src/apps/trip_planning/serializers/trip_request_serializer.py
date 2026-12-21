from rest_framework import serializers

from src.apps.checkpoints.services.checkpoint_generator import (
    DEFAULT_INTERVAL_MILES,
    SUPPORTED_INTERVALS_MILES,
)
from src.apps.routing.serializers.route_request_serializer import RouteRequestSerializer
from src.apps.trip_planning.entities import TripRequest


class TripRequestSerializer(RouteRequestSerializer):
    checkpoint_interval_miles = serializers.ChoiceField(
        choices=SUPPORTED_INTERVALS_MILES, default=DEFAULT_INTERVAL_MILES
    )

    def to_trip_request(self) -> TripRequest:
        return TripRequest(
            route_request=self.to_route_request(),
            checkpoint_interval_miles=self.validated_data['checkpoint_interval_miles'],
        )
