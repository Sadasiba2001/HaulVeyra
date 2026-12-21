from django.test import SimpleTestCase

from src.apps.geocoding.entities import LocationMatch
from src.apps.geocoding.services.location_ranking import (
    find_house_number,
    find_missing_house_number,
    has_full_match,
    label_matches,
    rank_locations,
)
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

    def test_prefers_the_nearer_place_with_the_same_name(self) -> None:
        far = create_place(
            'Anjaiah Nagar', 'Hyderabad', 'Telangana', latitude=17.5, longitude=78.42
        )
        nearby = create_place(
            'Anjaiah Nagar', 'Hyderabad', 'Telangana', latitude=17.45, longitude=78.36
        )

        self.assertEqual(rank_locations('Anjaiah Nagar', (far, nearby), (17.44, 78.35))[0], nearby)

    def test_keeps_a_well_known_city_ahead_of_a_nearby_village(self) -> None:
        denver = create_place(
            'Denver', 'Denver', 'Colorado', importance=0.7, latitude=39.7, longitude=-105
        )
        village = create_place(
            'Denver', 'Denver', 'Indiana', importance=0.3, latitude=40.9, longitude=-86.1
        )

        self.assertEqual(rank_locations('Denver', (village, denver), (41.88, -87.63))[0], denver)

    def test_does_not_count_the_name_of_a_place_as_its_area(self) -> None:
        gachibowli = create_place('Gachibowli', 'Hyderabad', 'Telangana')
        gachimari = create_place('Gachimari', 'Gachimari', 'West Bengal')

        self.assertEqual(rank_locations('Gachi', (gachibowli, gachimari))[0], gachibowli)

    def test_ignores_a_typed_house_number_repeated_in_a_place_name(self) -> None:
        self.assert_first(
            '21/136 Gachibowli',
            create_place('21/136, Waverock', 'Gachibowli', 'Telangana'),
            create_place('21/136, 136', 'Hyderabad', 'Telangana'),
        )

    def test_finds_a_house_number_at_the_start(self) -> None:
        cases = (
            ('21/136, Banjara Basthi, Hyderabad', '21/136'),
            ('233 S Wacker Dr, Chicago', '233'),
            ('12A Park Street', '12A'),
            ('5th Avenue, New York', None),
            ('500032 Hyderabad', None),
            ('500032', None),
            ('233', None),
        )

        for query, house_number in cases:
            with self.subTest(query=query):
                self.assertEqual(find_house_number(query), house_number)

    def test_labels_full_and_partial_matches(self) -> None:
        address = create_place('233 South Wacker Drive', 'Chicago', 'Illinois', house_number='233')
        street = create_place('South Wacker Drive', 'Chicago', 'Illinois')
        other = create_place('Wacker Place', 'Chicago', 'Illinois')

        labelled = label_matches('233 S Wacker Dr, Chicago', (address, street, other))

        self.assertEqual(
            [location.match for location in labelled],
            [LocationMatch.FULL, LocationMatch.PARTIAL, LocationMatch.PARTIAL],
        )
        self.assertEqual(label_matches('Wacker', (other,))[0].match, LocationMatch.FULL)

    def test_reports_a_house_number_that_was_not_found(self) -> None:
        street = create_place('Whitehead Street', 'Key West', 'Florida')
        address = create_place('907 Whitehead Street', 'Key West', 'Florida', house_number='907')

        self.assertEqual(
            find_missing_house_number('99999 Whitehead St', (street, address)), '99999'
        )
        self.assertIsNone(find_missing_house_number('907 Whitehead St', (street, address)))
        self.assertIsNone(find_missing_house_number('Whitehead St', (street,)))
