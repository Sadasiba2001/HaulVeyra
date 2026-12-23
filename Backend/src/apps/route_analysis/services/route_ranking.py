import math
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from src.apps.risk.entities import RiskLevel
from src.apps.route_analysis.entities import AnalyzedRoute, RouteEligibility

ELIGIBILITY_ORDER = {
    RouteEligibility.ELIGIBLE: 0,
    RouteEligibility.INCOMPLETE_WEATHER: 1,
    RouteEligibility.NO_TRAVEL: 2,
}


@dataclass(frozen=True, slots=True)
class RankingCriterion:
    label: str
    get_value: Callable[[AnalyzedRoute], float]
    format_value: Callable[[float], str]
    format_exact_value: Callable[[float], str] | None = None


def format_miles(miles: float) -> str:
    return f'{miles:,.1f} miles'


def format_duration(total_seconds: float) -> str:
    hours, minutes = divmod(round(total_seconds / 60), 60)
    return f'{hours} h {minutes} min'


def format_exact_duration(total_seconds: float) -> str:
    total_minutes, seconds = divmod(round(total_seconds, 1), 60)
    hours, minutes = divmod(total_minutes, 60)
    return f'{hours:.0f} h {minutes:.0f} min {round(seconds, 1):g} s'


def get_average_risk(route: AnalyzedRoute) -> float:
    average_risk = route.summary.average_risk_score
    return math.inf if average_risk is None else average_risk


RANKING_CRITERIA = (
    RankingCriterion(
        'Severe-risk distance',
        lambda route: route.summary.get_miles(RiskLevel.SEVERE),
        format_miles,
    ),
    RankingCriterion(
        'High-risk distance',
        lambda route: route.summary.get_miles(RiskLevel.HIGH),
        format_miles,
    ),
    RankingCriterion('average risk score', get_average_risk, '{:.3f}'.format),
    RankingCriterion(
        'travel time',
        lambda route: route.assessment.route.duration_seconds,
        format_duration,
        format_exact_duration,
    ),
    RankingCriterion(
        'total distance', lambda route: route.assessment.route.distance_miles, format_miles
    ),
)


def rank_routes(routes: Iterable[AnalyzedRoute]) -> tuple[AnalyzedRoute, ...]:
    return tuple(sorted(routes, key=build_ranking_key))


def build_ranking_key(route: AnalyzedRoute) -> tuple[float, ...]:
    return (
        ELIGIBILITY_ORDER[route.summary.eligibility],
        route.summary.get_miles(RiskLevel.NO_TRAVEL),
        route.summary.incomplete_weather_miles,
        *(criterion.get_value(route) for criterion in RANKING_CRITERIA),
    )


def find_deciding_criterion(
    route: AnalyzedRoute, other: AnalyzedRoute
) -> RankingCriterion | None:
    return next(
        (
            criterion
            for criterion in RANKING_CRITERIA
            if criterion.get_value(route) != criterion.get_value(other)
        ),
        None,
    )
