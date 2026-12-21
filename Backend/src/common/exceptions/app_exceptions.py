from src.common.exceptions.base_exception import ApplicationError


class InvalidInputError(ApplicationError):
    default_message = 'The provided input is invalid'
    default_code = 'invalid_input'


class ResourceNotFoundError(ApplicationError):
    default_message = 'The requested resource was not found'
    default_code = 'resource_not_found'


class ResourceConflictError(ApplicationError):
    default_message = 'The request conflicts with the current state of the resource'
    default_code = 'resource_conflict'


class TooManyConcurrentRequestsError(ApplicationError):
    default_message = 'Too many trips are being planned right now; try again shortly'
    default_code = 'too_many_concurrent_requests'
    retry_after_seconds = 5


class ExternalServiceError(ApplicationError):
    default_message = 'An external service failed to process the request'
    default_code = 'external_service_error'


class ExternalServiceUnavailableError(ExternalServiceError):
    default_message = 'An external service is temporarily unavailable'
    default_code = 'external_service_unavailable'


class ExternalServiceRateLimitedError(ExternalServiceUnavailableError):
    pass


class ExternalServiceTimeoutError(ExternalServiceError):
    default_message = 'An external service took too long to respond'
    default_code = 'external_service_timeout'
