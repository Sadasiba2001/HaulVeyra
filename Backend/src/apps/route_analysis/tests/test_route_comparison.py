from django.test import SimpleTestCase

from src.apps.route_analysis.entities import (
    AnalysisStatus,
    RecommendationOutcome,
    RouteComparison,
)
from src.apps.route_analysis.services.route_comparison import compare_routes
from src.apps.route_analysis.tests.factories import (
    HIGH,
    LOW,
    MODERATE,
    NO_TRAVEL,
    SEVERE,
    UNKNOWN,
    create_assessment,
)


def get_order(comparison: RouteComparison) -> list[str]:
    return [route.analysis.route_id for route in comparison.routes]


class RouteComparisonTests(SimpleTestCase):
    def test_prefers_fewest_severe_miles_before_everything_else(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [SEVERE, LOW, LOW, LOW], hours=1),
                create_assessment('route-2', [HIGH, HIGH, HIGH, HIGH], hours=9),
            ]
        )

        self.assertEqual(comparison.recommended_route_id, 'route-2')
        self.assertEqual(
            comparison.explanation,
            'Recommended over route-1 on Severe-risk distance: '
            '0.0 miles compared with 25.0 miles.',
        )
        self.assertEqual(
            comparison.routes[1].reason,
            'Ranked below route-2 on Severe-risk distance: 25.0 miles compared with 0.0 miles.',
        )

    def test_prefers_fewest_high_miles_second(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [HIGH, LOW, LOW, LOW], hours=1),
                create_assessment('route-2', [MODERATE, MODERATE, MODERATE, LOW], hours=9),
            ]
        )

        self.assertEqual(comparison.recommended_route_id, 'route-2')
        self.assertIn('High-risk distance', comparison.explanation)

    def test_prefers_lowest_average_risk_third(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [MODERATE, MODERATE, LOW], hours=1),
                create_assessment('route-2', [MODERATE, LOW, LOW], hours=9),
            ]
        )

        self.assertEqual(comparison.recommended_route_id, 'route-2')
        self.assertIn(
            'average risk score: 0.500 compared with 1.000', comparison.explanation
        )

    def test_prefers_shortest_travel_time_for_equal_risk(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [LOW, LOW], hours=3.5),
                create_assessment('route-2', [LOW, LOW], hours=2),
            ]
        )

        self.assertEqual(comparison.recommended_route_id, 'route-2')
        self.assertIn('travel time: 2 h 0 min compared with 3 h 30 min', comparison.explanation)

    def test_compares_travel_time_in_seconds(self) -> None:
        slower = create_assessment('route-1', [LOW, LOW], distances=[0, 50], hours=7220 / 3600)
        faster = create_assessment('route-2', [LOW, LOW], distances=[0, 60], hours=7190 / 3600)

        comparison = compare_routes([slower, faster])

        self.assertEqual(get_order(comparison), ['route-2', 'route-1'])
        self.assertEqual(
            comparison.explanation,
            'Recommended over route-1 on travel time: '
            '1 h 59 min 50 s compared with 2 h 0 min 20 s.',
        )

    def test_uses_distance_and_then_provider_order_for_remaining_ties(self) -> None:
        longer = create_assessment('route-1', [LOW, LOW], distances=[0, 60])
        shorter = create_assessment('route-2', [LOW, LOW], distances=[0, 50])
        self.assertEqual(get_order(compare_routes([longer, shorter])), ['route-2', 'route-1'])

        identical = [create_assessment(route_id, [LOW, LOW]) for route_id in ('b', 'a')]
        comparison = compare_routes(identical)
        self.assertEqual(get_order(comparison), ['b', 'a'])
        self.assertIn('equal on every criterion', comparison.explanation)

    def test_average_risk_does_not_depend_on_length_or_checkpoint_count(self) -> None:
        short = create_assessment('route-1', [MODERATE, LOW, LOW], distances=[0, 50, 100])
        long = create_assessment(
            'route-2', [MODERATE, MODERATE, LOW, LOW, LOW], distances=[0, 50, 100, 150, 200]
        )

        averages = [
            route.analysis.summary.average_risk_score
            for route in compare_routes([short, long]).routes
        ]

        self.assertEqual(averages, [0.5, 0.5])

    def test_incomplete_weather_never_ranks_above_complete_weather(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [LOW, UNKNOWN, LOW], hours=1),
                create_assessment('route-2', [SEVERE, SEVERE, LOW], hours=9),
            ]
        )

        self.assertEqual(comparison.recommended_route_id, 'route-2')
        self.assertIn('only route with complete weather', comparison.explanation)
        self.assertIn('Severe weather risk', comparison.warnings[0])
        self.assertTrue(comparison.is_provisional)
        self.assertIn('Provisional: route-1 could not', comparison.provisional_reason)
        self.assertIn('may change', comparison.provisional_reason)
        self.assertEqual(comparison.analysis_status, AnalysisStatus.PARTIAL)

    def test_does_not_recommend_without_complete_weather(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [LOW, UNKNOWN]),
                create_assessment('route-2', [NO_TRAVEL, LOW]),
            ]
        )

        self.assertEqual(comparison.outcome, RecommendationOutcome.INSUFFICIENT_WEATHER_DATA)
        self.assertIsNone(comparison.recommended_route_id)
        self.assertEqual(get_order(comparison), ['route-1', 'route-2'])
        self.assertFalse(any(route.is_recommended for route in comparison.routes))
        self.assertIn('incomplete for route-1', comparison.warnings[-1])

    def test_advises_against_travel_when_every_route_is_unsafe(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [NO_TRAVEL, NO_TRAVEL, LOW]),
                create_assessment('route-2', [LOW, NO_TRAVEL, LOW]),
            ]
        )

        self.assertEqual(comparison.outcome, RecommendationOutcome.DO_NOT_TRAVEL)
        self.assertIsNone(comparison.recommended_route_id)
        self.assertEqual(get_order(comparison), ['route-2', 'route-1'])

    def test_supports_fewer_than_three_routes(self) -> None:
        for count in (1, 2, 3):
            with self.subTest(count=count):
                comparison = compare_routes(
                    create_assessment(f'route-{number}', [LOW, LOW]) for number in range(count)
                )
                self.assertEqual(
                    [route.rank for route in comparison.routes], [*range(1, count + 1)]
                )
                self.assertTrue(comparison.routes[0].is_recommended)

    def test_complete_analysis_is_not_provisional(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [LOW, LOW]),
                create_assessment('route-2', [NO_TRAVEL, LOW]),
            ]
        )

        self.assertEqual(comparison.analysis_status, AnalysisStatus.COMPLETE)
        self.assertEqual(comparison.recommended_route_id, 'route-1')
        self.assertFalse(comparison.is_provisional)

    def test_failed_route_makes_recommendation_provisional(self) -> None:
        comparison = compare_routes([create_assessment('route-1', [LOW, LOW])], ['route-2'])

        self.assertIn('route-2', comparison.provisional_reason)
        self.assertEqual(comparison.analysis_status, AnalysisStatus.PARTIAL)

    def test_does_not_claim_every_route_is_unsafe_when_one_was_not_analyzed(self) -> None:
        comparison = compare_routes([create_assessment('route-1', [NO_TRAVEL, LOW])], ['route-2'])

        self.assertEqual(
            comparison.outcome, RecommendationOutcome.INSUFFICIENT_WEATHER_DATA
        )
        self.assertIsNone(comparison.recommended_route_id)

    def test_missing_weather_cannot_rescue_a_no_travel_route(self) -> None:
        comparison = compare_routes(
            [
                create_assessment('route-1', [LOW, LOW]),
                create_assessment('route-2', [NO_TRAVEL, UNKNOWN]),
            ]
        )

        self.assertFalse(comparison.is_provisional)
        self.assertEqual(comparison.analysis_status, AnalysisStatus.PARTIAL)

    def test_unrecommended_result_is_not_provisional(self) -> None:
        comparison = compare_routes([create_assessment('route-1', [UNKNOWN, LOW])])

        self.assertIsNone(comparison.recommended_route_id)
        self.assertFalse(comparison.is_provisional)

    def test_ranking_is_deterministic(self) -> None:
        assessments = [
            create_assessment('route-1', [HIGH, LOW, UNKNOWN]),
            create_assessment('route-2', [MODERATE, LOW, LOW]),
            create_assessment('route-3', [MODERATE, LOW, LOW]),
        ]

        results = [compare_routes(assessments) for _ in range(5)]

        self.assertTrue(all(result == results[0] for result in results))

    def test_never_promises_safe_travel(self) -> None:
        comparison = compare_routes([create_assessment('route-1', [LOW, LOW])])

        self.assertIn('do not guarantee safe travel', comparison.limitations[0])
