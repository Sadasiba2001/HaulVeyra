from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from src.apps.checkpoints.entities import Checkpoint
from src.apps.risk.entities import CheckpointRisk, Hazard, RiskLevel
from src.apps.routing.entities import Route
from src.apps.weather.entities import ArrivalWeather


class RouteEligibility(StrEnum):
    ELIGIBLE = 'eligible'
    INCOMPLETE_WEATHER = 'incomplete_weather'
    NO_TRAVEL = 'no_travel'


class AnalysisStatus(StrEnum):
    COMPLETE = 'complete'
    PARTIAL = 'partial'


class RecommendationOutcome(StrEnum):
    RECOMMENDED = 'recommended'
    INSUFFICIENT_WEATHER_DATA = 'insufficient_weather_data'
    DO_NOT_TRAVEL = 'do_not_travel'


@dataclass(frozen=True, slots=True)
class CheckpointAssessment:
    checkpoint: Checkpoint
    weather: ArrivalWeather
    risk: CheckpointRisk


@dataclass(frozen=True, slots=True)
class RouteAssessment:
    route_id: str
    route: Route
    checkpoints: tuple[CheckpointAssessment, ...]


@dataclass(frozen=True, slots=True)
class RiskExposure:
    risk_level: RiskLevel
    checkpoint_count: int
    miles: float


@dataclass(frozen=True, slots=True)
class HazardousSection:
    risk_level: RiskLevel
    hazards: tuple[Hazard, ...]
    start_checkpoint_id: str
    end_checkpoint_id: str
    start_mile: float
    end_mile: float
    start_time: datetime
    end_time: datetime

    @property
    def length_miles(self) -> float:
        return round(self.end_mile - self.start_mile, 1)


@dataclass(frozen=True, slots=True)
class ExclusionReason:
    code: str
    message: str
    checkpoint_count: int


@dataclass(frozen=True, slots=True)
class RouteSummary:
    overall_risk: RiskLevel
    eligibility: RouteEligibility
    exclusion_reasons: tuple[ExclusionReason, ...]
    risk_distribution: tuple[RiskExposure, ...]
    average_risk_score: float | None
    hazardous_miles: float
    hazardous_distance_percent: float
    incomplete_weather_miles: float
    primary_hazards: tuple[Hazard, ...]
    hazardous_sections: tuple[HazardousSection, ...]
    weather_completeness_percent: float

    def get_miles(self, risk_level: RiskLevel) -> float:
        return next(
            exposure.miles
            for exposure in self.risk_distribution
            if exposure.risk_level is risk_level
        )


@dataclass(frozen=True, slots=True)
class AnalyzedRoute:
    assessment: RouteAssessment
    summary: RouteSummary

    @property
    def route_id(self) -> str:
        return self.assessment.route_id


@dataclass(frozen=True, slots=True)
class RankedRoute:
    rank: int
    is_recommended: bool
    reason: str
    analysis: AnalyzedRoute


@dataclass(frozen=True, slots=True)
class RouteComparison:
    analysis_status: AnalysisStatus
    outcome: RecommendationOutcome
    recommended_route_id: str | None
    provisional_reason: str | None
    explanation: str
    routes: tuple[RankedRoute, ...]
    warnings: tuple[str, ...]
    limitations: tuple[str, ...]

    @property
    def is_provisional(self) -> bool:
        return self.provisional_reason is not None
