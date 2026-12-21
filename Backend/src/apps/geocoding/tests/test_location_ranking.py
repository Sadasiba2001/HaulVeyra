from django.test import SimpleTestCase

from src.apps.geocoding.services.location_ranking import has_full_match, rank_locations
from src.apps.geocoding.tests.factories import create_location


def create_place(name: str, city: str, state: str, **overrides):
    return create_location(
        name=name,
        city=city,
        state=state,
        formatted_address=f'{name}, {city}, {state}',
        **overrides,
    )


class LocationRankingTests(SimpleTestCase):
    def assert_first(self, query: str, expected, *others) -> None:
        self.assertEqual(rank_locations(query, (*others, expected))[0], expected)

    def test_prefers_the_place_in_the_named_city(self) -> None:
        self.assert_first(
            'Jagannath Temple Puri',
            create_place('Jagannath Temple', 'Puri', 'Odisha', confidence=0.67),
            create_place('Puri Jagannath Temple', 'Hyderabad', 'Telangana', confidence=1),
        )

    def test_prefers_the_better_known_place_with_the_same_name(self) -> None:
        self.assert_first(
            'Denver',
            create_place('Denver', 'Denver', 'Colorado', importance=0.7),
            create_place('Denver', 'Denver', 'Indiana', importance=0.39),
        )

    def test_recognizes_an_older_name(self) -> None:
        self.assert_first(
            'Bangalore',
            create_place(
                'Bengaluru',
                'Bengaluru',
                'Karnataka',
                other_names=('ಬೆಂಗಳೂರು', 'Bangalore'),
                importance=0.6,
            ),
            create_place('Baglor', 'Chikhalchua', 'Odisha', importance=0.1),
            create_place('Bangalore South', 'Bangalore South', 'Karnataka', confidence=1),
        )

    def test_accepts_small_spelling_differences(self) -> None:
        bhubaneswar = create_place('Bhubaneshwar', 'Bhubaneshwar', 'Odisha')

        self.assertTrue(has_full_match('bhubaneswar', (bhubaneswar,)))
        self.assertTrue(has_full_match('Bhubáneswar odi', (bhubaneswar,)))
        self.assertFalse(has_full_match('bhubaneswar airport', (bhubaneswar,)))
