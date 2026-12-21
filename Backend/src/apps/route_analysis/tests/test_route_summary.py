from django.test import SimpleTestCase

from src.apps.risk.entities import Hazard, RiskLevel
from src.apps.route_analysis.entities import RouteEligibility
from src.apps.route_analysis.services.route_summary import summarize_route
from src.apps.route_analysis.tests.factories import (
    HIGH,
    HIGH_RAIN,
    LOW,
    MODERATE,
    NO_TRAVEL,
    SEVERE,
    UNKNOWN,
    create_assessment,
)


class RouteSummaryTests(SimpleTestCase):
    def test_measures_exposure_by_distance(self) -> None:
        summary = summarize_route(
            create_assessment(
                'route-1',
                [LOW, SEVERE, HIGH, MODERATE, LOW],
                distances=[0, 25, 50, 75, 80],
            )
        )

        self.assertEqual(summary.overall_risk, RiskLevel.SEVERE)
        self.assertEqual(summary.eligibility, RouteEligibility.ELIGIBLE)
        self.assertEqual(
            {
                item.risk_level: (item.checkpoint_count, item.miles)
                for item in summary.risk_distribution
            },
            {
                RiskLevel.LOW: (2, 25),
                RiskLevel.MODERATE: (1, 5),
                RiskLevel.HIGH: (1, 25),
                RiskLevel.SEVERE: (1, 25),
                RiskLevel.NO_TRAVEL: (0, 0),
                RiskLevel.UNKNOWN: (0, 0),
            },
        )
        self.assertEqual(summary.average_risk_score, round((75 + 50 + 5) / 80, 3))
        self.assertEqual(summary.hazardous_miles, 50)
        self.assertEqual(summary.hazardous_distance_percent, 62.5)
        self.assertEqual(summary.weather_completeness_percent, 100)

    def test_low_risk_route_has_no_hazards(self) -> None:
        summary = summarize_route(create_assessment('route-1', [LOW, LOW]))

        self.assertEqual(summary.overall_risk, RiskLevel.LOW)
        self.assertEqual(summary.average_risk_score, 0)
        self.assertEqual(summary.primary_hazards, ())
        self.assertEqual(summary.hazardous_sections, ())

    def test_groups_hazardous_sections_and_sorts_by_severity(self) -> None:
        summary = summarize_route(
            create_assessment('route-1', [HIGH, HIGH_RAIN, LOW, SEVERE, LOW])
        )

        severe, high = summary.hazardous_sections
        self.assertEqual(severe.risk_level, RiskLevel.SEVERE)
        self.assertEqual((severe.start_mile, severe.end_mile), (75, 100))
        self.assertEqual(high.hazards, (Hazard.WIND, Hazard.RAIN))
        self.assertEqual((high.start_mile, high.end_mile, high.length_miles), (0, 50, 50))
        self.assertEqual(high.start_checkpoint_id, 'route-1-checkpoint-1')
        self.assertEqual(high.end_checkpoint_id, 'route-1-checkpoint-3')
        self.assertEqual(summary.primary_hazards, (Hazard.WIND,))

    def test_destination_hazard_affects_eligibility_without_adding_miles(self) -> None:
        summary = summarize_route(create_assessment('route-1', [LOW, LOW, NO_TRAVEL]))

        self.assertEqual(summary.eligibility, RouteEligibility.NO_TRAVEL)
        self.assertEqual(summary.overall_risk, RiskLevel.NO_TRAVEL)
        self.assertEqual(summary.hazardous_miles, 0)
        self.assertEqual(summary.hazardous_sections[0].length_miles, 0)

    def test_unknown_weather_is_never_low_risk(self) -> None:
        summary = summarize_route(create_assessment('route-1', [LOW, UNKNOWN, LOW]))

        self.assertEqual(summary.overall_risk, RiskLevel.UNKNOWN)
        self.assertEqual(summary.eligibility, RouteEligibility.INCOMPLETE_WEATHER)
        self.assertEqual(summary.average_risk_score, 0)
        self.assertEqual(summary.incomplete_weather_miles, 25)
        self.assertEqual(summary.weather_completeness_percent, 66.6)

    def test_explains_every_exclusion(self) -> None:
        summary = summarize_route(
            create_assessment('route-1', [NO_TRAVEL, UNKNOWN, NO_TRAVEL, UNKNOWN, UNKNOWN])
        )

        self.assertEqual(
            [(reason.code, reason.checkpoint_count) for reason in summary.exclusion_reasons],
            [('no_travel_conditions', 2), ('provider_unavailable', 3)],
        )

    def test_eligible_route_has_no_exclusion_reasons(self) -> None:
        summary = summarize_route(create_assessment('route-1', [SEVERE, LOW]))

        self.assertEqual(summary.exclusion_reasons, ())

    def test_average_risk_is_missing_without_any_weather(self) -> None:
        summary = summarize_route(create_assessment('route-1', [UNKNOWN, UNKNOWN]))

        self.assertIsNone(summary.average_risk_score)
        self.assertEqual(summary.weather_completeness_percent, 0)
