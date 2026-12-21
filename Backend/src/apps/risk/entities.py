from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum


class RiskLevel(StrEnum):
    LOW = 'low'
    MODERATE = 'moderate'
    HIGH = 'high'
    SEVERE = 'severe'
    NO_TRAVEL = 'no_travel'
    UNKNOWN = 'unknown'

    @property
    def label(self) -> str:
        return self.value.replace('_', ' ').title()


RISK_SCORES = {
    RiskLevel.LOW: 0,
    RiskLevel.MODERATE: 1,
    RiskLevel.HIGH: 2,
    RiskLevel.SEVERE: 3,
    RiskLevel.NO_TRAVEL: 4,
}


class Hazard(StrEnum):
    WIND = 'wind'
    RAIN = 'rain'
    SNOW = 'snow'


class CargoWeightCategory(StrEnum):
    UP_TO_30000_LB = 'up_to_30000_lb'
    OVER_30000_LB = 'over_30000_lb'
    OVER_40000_LB = 'over_40000_lb'


@dataclass(frozen=True, slots=True)
class HazardAssessment:
    hazard: Hazard
    risk_level: RiskLevel
    measurement: float | None
    unit: str
    is_raised_by_cargo_weight: bool
    reason: str


@dataclass(frozen=True, slots=True)
class CheckpointRisk:
    overall_risk: RiskLevel
    cargo_weight_category: CargoWeightCategory
    hazards: tuple[HazardAssessment, ...]
    primary_hazards: tuple[Hazard, ...]
    triggered_hazards: tuple[Hazard, ...]
    reasons: tuple[str, ...]
    weather_completeness_percent: float

    @property
    def is_weather_complete(self) -> bool:
        return all(assessment.risk_level in RISK_SCORES for assessment in self.hazards)


def combine_risk_levels(levels: Iterable[RiskLevel]) -> RiskLevel:
    distinct_levels = set(levels)
    known_levels = distinct_levels - {RiskLevel.UNKNOWN}
    highest_known = max(known_levels, key=RISK_SCORES.__getitem__, default=RiskLevel.UNKNOWN)
    if RiskLevel.UNKNOWN in distinct_levels and highest_known is RiskLevel.LOW:
        return RiskLevel.UNKNOWN
    return highest_known
