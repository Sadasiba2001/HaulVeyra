from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from src.common.geography.polyline import Coordinate


class TimingMethod(StrEnum):
    PROVIDER = 'provider'
    INTERPOLATED = 'interpolated'
    ESTIMATED = 'estimated'


@dataclass(frozen=True, slots=True)
class Checkpoint:
    id: str
    sequence: int
    latitude: float
    longitude: float
    distance_miles: float
    arrival_time: datetime
    elapsed_seconds: int
    timing_method: TimingMethod

    @property
    def coordinate(self) -> Coordinate:
        return self.latitude, self.longitude
