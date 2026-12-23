from collections.abc import Iterable, Sequence

from src.apps.risk.entities import RiskLevel
from src.apps.route_analysis.entities import (
    AnalysisStatus,
    AnalyzedRoute,
    RankedRoute,
    RecommendationOutcome,
    RouteAssessment,
    RouteComparison,
    RouteEligibility,
)
from src.apps.route_analysis.services.route_ranking import find_deciding_criterion, rank_routes
from src.apps.route_analysis.services.route_summary import summarize_route

COMPARISON_LIMITATIONS = (
    'Recommendations compare forecast weather and travel time only. '
    'They do not guarantee safe travel.',
)
UNRECOMMENDED_EXPLANATIONS = {
    RecommendationOutcome.DO_NOT_TRAVEL: (
        'Do not travel: every route has No Travel conditions at the planned time.'
    ),
    RecommendationOutcome.INSUFFICIENT_WEATHER_DATA: (
        'No route can be recommended, because none has both complete weather data '
        'and conditions suitable for travel.'
    ),
}


def compare_routes(
    assessments: Iterable[RouteAssessment], failed_route_ids: Sequence[str] = ()
) -> RouteComparison:
    ranked = rank_routes(
        AnalyzedRoute(assessment, summarize_route(assessment)) for assessment in assessments
    )
    eligible = [
        route for route in ranked if route.summary.eligibility is RouteEligibility.ELIGIBLE
    ]
    recommended = eligible[0] if eligible else None
    outcome = get_outcome(ranked, recommended, failed_route_ids)
    routes = tuple(
        RankedRoute(
            rank=rank,
            is_recommended=route is recommended,
            reason=explain_ranking(route, eligible),
            analysis=route,
        )
        for rank, route in enumerate(ranked, start=1)
    )
    return RouteComparison(
        analysis_status=get_analysis_status(ranked, failed_route_ids),
        outcome=outcome,
        recommended_route_id=recommended.route_id if recommended else None,
        provisional_reason=(
            explain_provisional_status(ranked, failed_route_ids) if recommended else None
        ),
        explanation=routes[0].reason if recommended else UNRECOMMENDED_EXPLANATIONS[outcome],
        routes=routes,
        warnings=build_warnings(ranked, recommended),
        limitations=COMPARISON_LIMITATIONS,
    )


def get_outcome(
    ranked: Sequence[AnalyzedRoute],
    recommended: AnalyzedRoute | None,
    failed_route_ids: Sequence[str],
) -> RecommendationOutcome:
    if recommended:
        return RecommendationOutcome.RECOMMENDED
    if not failed_route_ids and all(
        route.summary.eligibility is RouteEligibility.NO_TRAVEL for route in ranked
    ):
        return RecommendationOutcome.DO_NOT_TRAVEL
    return RecommendationOutcome.INSUFFICIENT_WEATHER_DATA


def get_analysis_status(
    ranked: Sequence[AnalyzedRoute], failed_route_ids: Sequence[str]
) -> AnalysisStatus:
    has_missing_weather = any(
        route.summary.weather_completeness_percent < 100 for route in ranked
    )
    return (
        AnalysisStatus.PARTIAL
        if has_missing_weather or failed_route_ids
        else AnalysisStatus.COMPLETE
    )


def explain_provisional_status(
    ranked: Sequence[AnalyzedRoute], failed_route_ids: Sequence[str]
) -> str | None:
    unresolved_route_ids = [
        route.route_id
        for route in ranked
        if route.summary.eligibility is RouteEligibility.INCOMPLETE_WEATHER
    ] + list(failed_route_ids)
    if not unresolved_route_ids:
        return None
    return (
        f'Provisional: {", ".join(unresolved_route_ids)} could not be fully assessed. '
        'The recommendation may change when the missing data becomes available.'
    )


def explain_ranking(route: AnalyzedRoute, eligible: Sequence[AnalyzedRoute]) -> str:
    if route.summary.eligibility is RouteEligibility.NO_TRAVEL:
        return 'Not recommended: No Travel conditions are forecast on this route.'
    if route.summary.eligibility is RouteEligibility.INCOMPLETE_WEATHER:
        return 'Not recommended: weather data is incomplete, so the risk is not fully known.'
    if route is not eligible[0]:
        return f'Ranked below {eligible[0].route_id}{compare_values(route, eligible[0])}'
    if len(eligible) == 1:
        return (
            'Recommended: this is the only route with complete weather data '
            'and no No Travel conditions.'
        )
    return f'Recommended over {eligible[1].route_id}{compare_values(route, eligible[1])}'


def compare_values(route: AnalyzedRoute, other: AnalyzedRoute) -> str:
    criterion = find_deciding_criterion(route, other)
    if criterion is None:
        return ': both are equal on every criterion, so the provider order was kept.'
    values = [criterion.get_value(item) for item in (route, other)]
    value, other_value = map(criterion.format_value, values)
    if value == other_value and criterion.format_exact_value:
        value, other_value = map(criterion.format_exact_value, values)
    return f' on {criterion.label}: {value} compared with {other_value}.'


def build_warnings(
    ranked: Sequence[AnalyzedRoute], recommended: AnalyzedRoute | None
) -> tuple[str, ...]:
    warnings = []
    if recommended and recommended.summary.overall_risk in (RiskLevel.HIGH, RiskLevel.SEVERE):
        warnings.append(
            f'The recommended route still has {recommended.summary.overall_risk.label} '
            'weather risk.'
        )
    incomplete_route_ids = [
        route.route_id for route in ranked if route.summary.weather_completeness_percent < 100
    ]
    if incomplete_route_ids and recommended is None:
        warnings.append(
            f'Weather data is incomplete for {", ".join(incomplete_route_ids)}, '
            'so these routes cannot be compared reliably.'
        )
    return tuple(warnings)
