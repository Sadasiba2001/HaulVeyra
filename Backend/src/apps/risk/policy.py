from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType

from src.apps.risk.entities import CargoWeightCategory, Hazard, RiskLevel

HEAVY_CARGO_LB = 30_000
VERY_HEAVY_CARGO_LB = 40_000


@dataclass(frozen=True, slots=True)
class HazardThresholds:
    unit: str
    moderate_from: float
    high_from: float
    severe_from: float
    no_travel_limit: float
    is_limit_no_travel: bool

    def classify(self, measurement: float) -> RiskLevel:
        if measurement > self.no_travel_limit or (
            self.is_limit_no_travel and measurement == self.no_travel_limit
        ):
            return RiskLevel.NO_TRAVEL
        if measurement >= self.severe_from:
            return RiskLevel.SEVERE
        if measurement >= self.high_from:
            return RiskLevel.HIGH
        if measurement >= self.moderate_from:
            return RiskLevel.MODERATE
        return RiskLevel.LOW


@dataclass(frozen=True, slots=True)
class WindLoadRule:
    wind_risk: RiskLevel
    cargo_weight_over_lb: float
    raised_risk: RiskLevel


@dataclass(frozen=True, slots=True)
class RiskPolicy:
    thresholds: Mapping[Hazard, HazardThresholds]
    wind_load_rules: tuple[WindLoadRule, ...]


def categorize_cargo_weight(cargo_weight_lb: float) -> CargoWeightCategory:
    if cargo_weight_lb > VERY_HEAVY_CARGO_LB:
        return CargoWeightCategory.OVER_40000_LB
    if cargo_weight_lb > HEAVY_CARGO_LB:
        return CargoWeightCategory.OVER_30000_LB
    return CargoWeightCategory.UP_TO_30000_LB


ASSESSMENT_RISK_POLICY = RiskPolicy(
    thresholds=MappingProxyType(
        {
            Hazard.WIND: HazardThresholds('mph', 25, 35, 45, 55, is_limit_no_travel=True),
            Hazard.RAIN: HazardThresholds('in/hr', 0.1, 0.25, 0.5, 1.0, is_limit_no_travel=False),
            Hazard.SNOW: HazardThresholds('in/hr', 0.5, 1.0, 2.0, 3.0, is_limit_no_travel=False),
        }
    ),
    wind_load_rules=(
        WindLoadRule(RiskLevel.SEVERE, HEAVY_CARGO_LB, RiskLevel.NO_TRAVEL),
        WindLoadRule(RiskLevel.HIGH, VERY_HEAVY_CARGO_LB, RiskLevel.SEVERE),
    ),
)
