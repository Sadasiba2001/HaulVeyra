from src.common.exceptions import InvalidInputError


class InvalidTimelineTokenError(InvalidInputError):
    default_message = 'The timeline token is invalid; plan the trip again to get a new one'
    default_code = 'invalid_timeline_token'


class ExpiredTimelineTokenError(InvalidInputError):
    default_message = 'The timeline token has expired; plan the trip again to get a new one'
    default_code = 'expired_timeline_token'
