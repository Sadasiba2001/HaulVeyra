from datetime import UTC, datetime

from django.core import signing

from src.apps.trip_planning.entities import TimelineSource
from src.apps.trip_planning.exceptions import (
    ExpiredTimelineTokenError,
    InvalidTimelineTokenError,
)

TOKEN_SALT = 'trip-planning.weather-timeline.v1'


def create_timeline_token(source: TimelineSource) -> str:
    return signing.dumps(
        {
            'departure': source.departure_time.timestamp(),
            'cargo': source.cargo_weight_lb,
            'interval': source.checkpoint_interval_miles,
            'routes': source.route_coordinates,
        },
        salt=TOKEN_SALT,
        compress=True,
    )


def read_timeline_token(token: str, max_age_seconds: int) -> TimelineSource:
    try:
        payload = signing.loads(token, salt=TOKEN_SALT, max_age=max_age_seconds)
    except signing.SignatureExpired:
        raise ExpiredTimelineTokenError() from None
    except signing.BadSignature:
        raise InvalidTimelineTokenError() from None
    return TimelineSource(
        departure_time=datetime.fromtimestamp(payload['departure'], UTC),
        cargo_weight_lb=payload['cargo'],
        checkpoint_interval_miles=payload['interval'],
        route_coordinates={
            route_id: tuple((latitude, longitude) for latitude, longitude in coordinates)
            for route_id, coordinates in payload['routes'].items()
        },
    )
