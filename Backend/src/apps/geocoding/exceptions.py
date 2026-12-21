from src.common.exceptions import InvalidInputError


class LocationOutsideSupportedAreaError(InvalidInputError):
    default_message = 'This point is not on land in a supported country'
    default_code = 'location_outside_supported_area'
