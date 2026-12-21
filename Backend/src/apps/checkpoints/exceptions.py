from src.common.exceptions import ExternalServiceError, InvalidInputError


class UnsupportedIntervalError(InvalidInputError):
    default_message = 'The checkpoint interval is not supported'
    default_code = 'unsupported_checkpoint_interval'


class InvalidRouteGeometryError(ExternalServiceError):
    default_message = 'The routing provider returned an unusable route geometry'
    default_code = 'invalid_route_geometry'
