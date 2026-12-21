from django.test import SimpleTestCase

from src.common.geography.polyline import decode_polyline


class DecodePolylineTests(SimpleTestCase):
    def test_decodes_reference_example(self) -> None:
        self.assertEqual(
            decode_polyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5),
            ((38.5, -120.2), (40.7, -120.95), (43.252, -126.453)),
        )

    def test_applies_precision(self) -> None:
        self.assertEqual(decode_polyline('_p~iF~ps|U', 6), ((3.85, -12.02),))

    def test_decodes_empty_text(self) -> None:
        self.assertEqual(decode_polyline('', 5), ())
