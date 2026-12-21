from dataclasses import dataclass

SERVICE_NAME = 'HaulVeyra'


@dataclass(frozen=True, slots=True)
class ServiceHealth:
    status: str
    service: str


def get_service_health() -> ServiceHealth:
    return ServiceHealth(status='healthy', service=SERVICE_NAME)
