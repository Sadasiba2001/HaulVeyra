import math
from collections import Counter
from collections.abc import Sequence
from itertools import groupby, pairwise

from src.apps.risk.entities import RISK_SCORES, Hazard, RiskLevel, combine_risk_levels
from src.apps.route_analysis.entities import (
    CheckpointAssessment,
    ExclusionReason,
    HazardousSection,
    RiskExposure,
    RouteAssessment,
    RouteEligibility,
    RouteSummary,
)

HAZARDOUS_LEVELS = frozenset({RiskLevel.HIGH, RiskLevel.SEVERE, RiskLevel.NO_TRAVEL})
MILES_DECIMAL_PLACES = 1
AVERAGE_RISK_DECIMAL_PLACES = 3


def summarize_route(assessment: RouteAssessment) -> RouteSummary:
    checkpoints = assessment.checkpoints
    segment_miles = get_segment_miles(checkpoints)
    risk_levels = [item.risk.overall_risk for item in checkpoints]
    overall_risk = combine_risk_levels(risk_levels)
    hazardous_miles = sum(
        miles
        for level, miles in zip(risk_levels, segment_miles, strict=True)
        if level in HAZARDOUS_LEVELS
    )
    return RouteSummary(
        overall_risk=overall_risk,
        eligibility=get_eligibility(checkpoints),
        exclusion_reasons=build_exclusion_reasons(checkpoints),
        risk_distribution=build_risk_distribution(risk_levels, segment_miles),
        average_risk_score=calculate_average_risk(risk_levels, segment_miles),
        hazardous_miles=round(hazardous_miles, MILES_DECIMAL_PLACES),
        hazardous_distance_percent=round(100 * hazardous_miles / sum(segment_miles), 1),
        incomplete_weather_miles=round(
            sum(
                miles
                for item, miles in zip(checkpoints, segment_miles, strict=True)
                if not item.risk.is_weather_complete
            ),
            MILES_DECIMAL_PLACES,
        ),
        primary_hazards=collect_hazards(
            [item for item in checkpoints if item.risk.overall_risk is overall_risk]
        ),
        hazardous_sections=find_hazardous_sections(checkpoints),
        weather_completeness_percent=calculate_completeness(checkpoints),
    )


def get_segment_miles(checkpoints: Sequence[CheckpointAssessment]) -> tuple[float, ...]:
    distances = [item.checkpoint.distance_miles for item in checkpoints]
    return (*(end - start for start, end in pairwise(distances)), 0.0)


def get_eligibility(checkpoints: Sequence[CheckpointAssessment]) -> RouteEligibility:
    if any(item.risk.overall_risk is RiskLevel.NO_TRAVEL for item in checkpoints):
        return RouteEligibility.NO_TRAVEL
    if not all(item.risk.is_weather_complete for item in checkpoints):
        return RouteEligibility.INCOMPLETE_WEATHER
    return RouteEligibility.ELIGIBLE


def build_exclusion_reasons(
    checkpoints: Sequence[CheckpointAssessment],
) -> tuple[ExclusionReason, ...]:
    no_travel_count = sum(item.risk.overall_risk is RiskLevel.NO_TRAVEL for item in checkpoints)
    no_travel_reasons = (
        ExclusionReason(
            'no_travel_conditions', 'No Travel conditions are forecast.', no_travel_count
        ),
    )
    issue_counts = Counter(item.weather.issue for item in checkpoints if item.weather.issue)
    return (no_travel_reasons if no_travel_count else ()) + tuple(
        ExclusionReason(issue.value, f'Weather is incomplete: {issue.explanation}.', count)
        for issue, count in issue_counts.items()
    )


def build_risk_distribution(
    risk_levels: Sequence[RiskLevel], segment_miles: Sequence[float]
) -> tuple[RiskExposure, ...]:
    return tuple(
        RiskExposure(
            risk_level=level,
            checkpoint_count=risk_levels.count(level),
            miles=round(
                sum(
                    miles
                    for checkpoint_level, miles in zip(risk_levels, segment_miles, strict=True)
                    if checkpoint_level is level
                ),
                MILES_DECIMAL_PLACES,
            ),
        )
        for level in RiskLevel
    )


def calculate_average_risk(
    risk_levels: Sequence[RiskLevel], segment_miles: Sequence[float]
) -> float | None:
    known_segments = [
        (RISK_SCORES[level], miles)
        for level, miles in zip(risk_levels, segment_miles, strict=True)
        if level is not RiskLevel.UNKNOWN
    ]
    known_miles = sum(miles for _, miles in known_segments)
    if known_miles == 0:
        return None
    weighted_score = sum(score * miles for score, miles in known_segments)
    return round(weighted_score / known_miles, AVERAGE_RISK_DECIMAL_PLACES)


def calculate_completeness(checkpoints: Sequence[CheckpointAssessment]) -> float:
    total_percent = sum(item.risk.weather_completeness_percent for item in checkpoints)
    return math.floor(10 * total_percent / len(checkpoints)) / 10


def collect_hazards(checkpoints: Sequence[CheckpointAssessment]) -> tuple[Hazard, ...]:
    hazards = {hazard for item in checkpoints for hazard in item.risk.primary_hazards}
    return tuple(hazard for hazard in Hazard if hazard in hazards)


def find_hazardous_sections(
    checkpoints: Sequence[CheckpointAssessment],
) -> tuple[HazardousSection, ...]:
    sections = []
    next_index = 0
    for level, group in groupby(checkpoints, key=lambda item: item.risk.overall_risk):
        section_checkpoints = list(group)
        next_index += len(section_checkpoints)
        if level in HAZARDOUS_LEVELS:
            start = section_checkpoints[0].checkpoint
            end = checkpoints[min(next_index, len(checkpoints) - 1)].checkpoint
            sections.append(
                HazardousSection(
                    risk_level=level,
                    hazards=collect_hazards(section_checkpoints),
                    start_checkpoint_id=start.id,
                    end_checkpoint_id=end.id,
                    start_mile=start.distance_miles,
                    end_mile=end.distance_miles,
                    start_time=start.arrival_time,
                    end_time=end.arrival_time,
                )
            )
    return tuple(
        sorted(
            sections,
            key=lambda section: (RISK_SCORES[section.risk_level], section.length_miles),
            reverse=True,
        )
    )
