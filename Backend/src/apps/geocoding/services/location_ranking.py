import re
import unicodedata
from collections.abc import Iterable
from dataclasses import replace
from difflib import SequenceMatcher

from src.apps.geocoding.entities import Location, LocationMatch
from src.common.geography.distance import calculate_distance_meters
from src.common.geography.polyline import Coordinate

SIMILAR_WORD_RATIO = 0.85
QUERY_MATCH_WEIGHT = 2
AREA_MATCH_SCORE = 0.5
NEARBY_SCORE = 0.5
NEARBY_DISTANCE_METERS = 50_000
ACCENT_MARKS = re.compile(r'[\u0300-\u036f]')
HOUSE_NUMBER = re.compile(
    r'^\s*(?P<number>\d+[a-z]?(?:[/-]\d+[a-z]?)+|\d{1,5}[a-z]?)[\s,]+(?=.*[^\W\d_])',
    re.IGNORECASE,
)


def rank_locations(
    query: str, locations: Iterable[Location], near: Coordinate | None = None
) -> tuple[Location, ...]:
    query_words = split_words(query)
    house_number_words = split_words(find_house_number(query))
    unique_locations: dict[str, Location] = {}
    for location in sorted(
        locations,
        key=lambda location: score_location(query_words, location, near, house_number_words),
        reverse=True,
    ):
        unique_locations.setdefault(location.formatted_address.casefold(), location)
    return tuple(unique_locations.values())


def has_full_match(query: str, locations: Iterable[Location]) -> bool:
    query_words = split_words(query)
    return any(measure_query_match(query_words, location) == 1 for location in locations)


def label_matches(query: str, locations: Iterable[Location]) -> tuple[Location, ...]:
    house_number = find_house_number(query)
    query_words = split_words(HOUSE_NUMBER.sub('', query) if house_number else query)
    return tuple(
        replace(
            location,
            match=LocationMatch.FULL
            if measure_overlap(query_words, list_location_words(query_words, location)) == 1
            and (not house_number or is_at_house_number(location, house_number))
            else LocationMatch.PARTIAL,
        )
        for location in locations
    )


def find_missing_house_number(query: str, locations: Iterable[Location]) -> str | None:
    house_number = find_house_number(query)
    if not house_number or any(
        is_at_house_number(location, house_number) for location in locations
    ):
        return None
    return house_number


def find_house_number(query: str) -> str | None:
    found = HOUSE_NUMBER.match(query)
    return found and found['number']


def is_at_house_number(location: Location, house_number: str) -> bool:
    return bool(location.house_number) and normalize_house_number(
        location.house_number
    ) == normalize_house_number(house_number)


def normalize_house_number(house_number: str) -> str:
    return re.sub(r'\s', '', house_number).casefold()


def score_location(
    query_words: list[str],
    location: Location,
    near: Coordinate | None = None,
    house_number_words: list[str] | None = None,
) -> float:
    name_words = split_words(find_matching_name(query_words, location))
    other_words = [word for word in query_words if not has_similar_word(word, name_words)]
    area_words = split_words(location.city, location.district, location.state)
    has_area_match = any(has_similar_word(word, area_words) for word in other_words)
    return round(
        QUERY_MATCH_WEIGHT * measure_query_match(query_words, location)
        + measure_overlap(
            [word for word in name_words if word not in (house_number_words or ())], query_words
        )
        + AREA_MATCH_SCORE * has_area_match
        + location.importance
        + measure_nearness(location, near),
        2,
    )


def measure_nearness(location: Location, near: Coordinate | None) -> float:
    if not near:
        return 0
    distance = calculate_distance_meters(near, location.coordinate)
    return NEARBY_SCORE * NEARBY_DISTANCE_METERS / (NEARBY_DISTANCE_METERS + distance)


def measure_query_match(query_words: list[str], location: Location) -> float:
    location_words = list_location_words(query_words, location)
    return max(measure_overlap(query_words, location_words), location.confidence)


def list_location_words(query_words: list[str], location: Location) -> list[str]:
    return split_words(
        location.name,
        find_matching_name(query_words, location),
        location.formatted_address,
        location.city,
        location.district,
        location.state,
        location.postcode,
        location.country,
    )


def find_matching_name(query_words: list[str], location: Location) -> str | None:
    return next(
        (
            name
            for name in location.other_names
            if (words := set(split_words(name))) and words <= set(query_words)
        ),
        location.name,
    )


def measure_overlap(words: list[str], candidates: list[str]) -> float:
    if not words:
        return 0
    return sum(has_similar_word(word, candidates) for word in words) / len(words)


def has_similar_word(word: str, candidates: Iterable[str]) -> bool:
    return any(
        candidate.startswith(word)
        or SequenceMatcher(None, word, candidate).ratio() >= SIMILAR_WORD_RATIO
        for candidate in candidates
    )


def split_words(*texts: str | None) -> list[str]:
    text = ' '.join(text for text in texts if text).casefold()
    without_accents = ACCENT_MARKS.sub('', unicodedata.normalize('NFKD', text))
    return re.sub(r'[^\w\u0900-\u0dff]|_', ' ', without_accents).split()
