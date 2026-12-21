from itertools import product
from typing import Any

from django.test import SimpleTestCase

from src.apps.risk.entities import (
    CargoWeightCategory,
    CheckpointRisk,
    Hazard,
    RiskLevel,
    combine_risk_levels,
)
from src.apps.risk.services.risk_engine import RiskEngine
from src.apps.weather.tests.factories import create_arrival_weather

LOW = RiskLevel.LOW
MODERATE = RiskLevel.MODERATE
HIGH = RiskLevel.HIGH
SEVERE = RiskLevel.SEVERE
NO_TRAVEL = RiskLevel.NO_TRAVEL
UNKNOWN = RiskLevel.UNKNOWN


def assess(cargo_weight_lb: float = 20_000, **weather: Any) -> CheckpointRisk:
    return RiskEngine().assess(create_arrival_weather(**weather), cargo_weight_lb)


class RiskEngineTests(SimpleTestCase):
    def assert_boundaries(
        self, field: str, hazard: Hazard, cases: tuple[tuple[float, RiskLevel], ...]
    ) -> None:
        for measurement, expected_level in cases:
            with self.subTest(field=field, measurement=measurement):
                risk = assess(**{field: measurement})
                assessment = next(item for item in risk.hazards if item.hazard is hazard)
                self.assertEqual(assessment.risk_level, expected_level)
                self.assertEqual(risk.overall_risk, expected_level)

    def test_wind_boundaries(self) -> None:
        self.assert_boundaries(
            'wind_speed_mph',
            Hazard.WIND,
            (
                (0, LOW),
                (24.99, LOW),
                (25, MODERATE),
                (34.99, MODERATE),
                (35, HIGH),
                (44.99, HIGH),
                (45, SEVERE),
                (54.99, SEVERE),
                (55, NO_TRAVEL),
                (90, NO_TRAVEL),
            ),
        )

    def test_rain_boundaries(self) -> None:
        self.assert_boundaries(
            'rain_in_per_hour',
            Hazard.RAIN,
            (
                (0, LOW),
                (0.0999, LOW),
                (0.10, MODERATE),
                (0.2499, MODERATE),
                (0.25, HIGH),
                (0.4999, HIGH),
                (0.50, SEVERE),
                (1.00, SEVERE),
                (1.0001, NO_TRAVEL),
            ),
        )

    def test_snow_boundaries(self) -> None:
        self.assert_boundaries(
            'snowfall_in_per_hour',
            Hazard.SNOW,
            (
                (0, LOW),
                (0.4999, LOW),
                (0.5, MODERATE),
                (0.9999, MODERATE),
                (1.0, HIGH),
                (1.9999, HIGH),
                (2.0, SEVERE),
                (3.0, SEVERE),
                (3.0001, NO_TRAVEL),
            ),
        )

    def test_wind_load_rules(self) -> None:
        cases = (
            (34.99, 80_000, MODERATE, False),
            (35, 40_000, HIGH, False),
            (35, 40_000.01, SEVERE, True),
            (44.99, 40_001, SEVERE, True),
            (45, 30_000, SEVERE, False),
            (45, 30_000.01, NO_TRAVEL, True),
            (54.99, 45_000, NO_TRAVEL, True),
            (55, 0, NO_TRAVEL, False),
        )

        for wind_speed, cargo_weight, expected_level, is_raised in cases:
            with self.subTest(wind_speed=wind_speed, cargo_weight=cargo_weight):
                risk = assess(cargo_weight, wind_speed_mph=wind_speed)
                self.assertEqual(risk.overall_risk, expected_level)
                self.assertEqual(risk.hazards[0].is_raised_by_cargo_weight, is_raised)

    def test_cargo_weight_does_not_change_rain_or_snow_risk(self) -> None:
        risk = assess(80_000, rain_in_per_hour=0.3, snowfall_in_per_hour=1.5)

        self.assertEqual(risk.overall_risk, HIGH)

    def test_cargo_weight_categories(self) -> None:
        cases = (
            (0, CargoWeightCategory.UP_TO_30000_LB),
            (30_000, CargoWeightCategory.UP_TO_30000_LB),
            (30_001, CargoWeightCategory.OVER_30000_LB),
            (40_000, CargoWeightCategory.OVER_30000_LB),
            (40_001, CargoWeightCategory.OVER_40000_LB),
        )

        for cargo_weight, expected_category in cases:
            with self.subTest(cargo_weight=cargo_weight):
                self.assertEqual(assess(cargo_weight).cargo_weight_category, expected_category)

    def test_combines_multiple_hazards(self) -> None:
        risk = assess(
            42_000, wind_speed_mph=36, rain_in_per_hour=0.12, snowfall_in_per_hour=2.5
        )

        self.assertEqual(risk.overall_risk, SEVERE)
        self.assertEqual(risk.primary_hazards, (Hazard.WIND, Hazard.SNOW))
        self.assertEqual(risk.triggered_hazards, (Hazard.WIND, Hazard.RAIN, Hazard.SNOW))
        self.assertEqual(
            risk.reasons,
            (
                'Sustained wind of 36 mph is in the High range; '
                'cargo over 40,000 lb raises it to Severe.',
                'Rain of 0.12 in/hr is in the Moderate range.',
                'Snowfall of 2.5 in/hr is in the Severe range.',
            ),
        )

    def test_explains_low_risk(self) -> None:
        risk = assess()

        self.assertEqual(risk.overall_risk, LOW)
        self.assertEqual(risk.primary_hazards, ())
        self.assertEqual(risk.triggered_hazards, ())
        self.assertEqual(len(risk.reasons), 1)
        self.assertEqual(risk.weather_completeness_percent, 100)
        self.assertTrue(risk.is_weather_complete)

    def test_gusts_do_not_change_risk(self) -> None:
        self.assertEqual(assess(45_000, wind_gust_mph=90).overall_risk, LOW)

    def test_missing_weather_is_unknown(self) -> None:
        for field in ('wind_speed_mph', 'rain_in_per_hour', 'snowfall_in_per_hour'):
            with self.subTest(field=field):
                risk = assess(**{field: None})
                self.assertEqual(risk.overall_risk, UNKNOWN)
                self.assertEqual(risk.weather_completeness_percent, 66.7)
                self.assertFalse(risk.is_weather_complete)
                self.assertIn('unavailable', risk.reasons[0])

        risk = assess(wind_speed_mph=None, rain_in_per_hour=None, snowfall_in_per_hour=None)
        self.assertEqual(risk.overall_risk, UNKNOWN)
        self.assertEqual(risk.weather_completeness_percent, 0)

    def test_missing_weather_does_not_hide_known_hazard(self) -> None:
        risk = assess(wind_speed_mph=60, rain_in_per_hour=None)

        self.assertEqual(risk.overall_risk, NO_TRAVEL)
        self.assertFalse(risk.is_weather_complete)
        self.assertEqual(risk.primary_hazards, (Hazard.WIND,))
        self.assertEqual(len(risk.reasons), 2)

    def test_rejects_invalid_numbers(self) -> None:
        for value in (-1, float('nan'), float('inf')):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    assess(wind_speed_mph=value)
                with self.assertRaises(ValueError):
                    assess(value)

    def test_overall_risk_matches_full_assessment(self) -> None:
        engine = RiskEngine()
        measurements = (None, 0, 0.3, 1.5, 30, 40, 50, 60)

        for wind_speed, precipitation, cargo_weight in product(
            measurements, measurements, (20_000, 35_000, 45_000)
        ):
            weather = create_arrival_weather(
                wind_speed_mph=wind_speed, rain_in_per_hour=precipitation
            )
            self.assertEqual(
                engine.get_overall_risk(weather, cargo_weight),
                engine.assess(weather, cargo_weight).overall_risk,
            )

    def test_combining_risk_levels(self) -> None:
        cases = (
            ((), UNKNOWN),
            ((LOW, LOW), LOW),
            ((LOW, HIGH, MODERATE), HIGH),
            ((LOW, UNKNOWN), UNKNOWN),
            ((MODERATE, UNKNOWN), MODERATE),
        )

        for levels, expected_level in cases:
            with self.subTest(levels=levels):
                self.assertEqual(combine_risk_levels(levels), expected_level)
