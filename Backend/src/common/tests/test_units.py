from django.test import SimpleTestCase

from src.common.units import (
    feet_to_meters,
    meters_to_miles,
    pounds_to_kilograms,
    pounds_to_metric_tons,
)


class UnitConversionTests(SimpleTestCase):
    def test_converts_exact_reference_values(self) -> None:
        self.assertAlmostEqual(pounds_to_kilograms(80_000), 36_287.3896)
        self.assertAlmostEqual(pounds_to_metric_tons(80_000), 36.2873896)
        self.assertAlmostEqual(feet_to_meters(13.5), 4.1148)
        self.assertAlmostEqual(meters_to_miles(1_609_344), 1_000)
