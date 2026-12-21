from src.common.exceptions import InvalidInputError, ResourceNotFoundError


class LocationNotRoutableError(InvalidInputError):
    default_message = 'The origin or destination is not close to a truck-accessible road'
    default_code = 'location_not_routable'


class UnsupportedTripAreaError(InvalidInputError):
    default_message = 'Trips must start, end and stay within one supported country'
    default_code = 'outside_supported_area'


class RouteNotFoundError(ResourceNotFoundError):
    default_message = 'No truck route is available for this trip'
    default_code = 'route_not_found'
