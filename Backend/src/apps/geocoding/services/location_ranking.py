import re
import unicodedata
from collections.abc import Iterable
from difflib import SequenceMatcher

from src.apps.geocoding.entities import Location

SIMILAR_WORD_RATIO = 0.85
AREA_MATCH_SCORE = 0.5
ACCENT_MARKS = re.compile(r'[\u0300-\u036f]')


def rank_locations(query: str, locations: Iterable[Location]) -> tuple[Location, ...]:
    query_words = split_words(query)
    unique_locations: dict[str, Location] = {}
    for location in sorted(
        locations, key=lambda location: score_location(query_words, location), reverse=True
    ):
        unique_locations.setdefault(location.formatted_address.casefold(), location)
    return tuple(unique_locations.values())


def has_full_match(query: str, locations: Iterable[Location]) -> bool:
    query_words = split_words(query)
    return any(measure_query_match(query_words, location) == 1 for location in locations)


def score_location(query_words: list[str], location: Location) -> float:
    area_words = split_words(location.city, location.district, location.state)
    has_area_match = any(has_similar_word(word, area_words) for word in query_words)
    return round(
        measure_query_match(query_words, location)
        + measure_overlap(split_words(find_matching_name(query_words, location)), query_words)
        + AREA_MATCH_SCORE * has_area_match
        + location.importance,
        2,
    )


def measure_query_match(query_words: list[str], location: Location) -> float:
    location_words = split_words(
        location.name,
        find_matching_name(query_words, location),
        location.formatted_address,
        location.city,
        location.district,
        location.state,
        location.postcode,
        location.country,
    )
    return max(measure_overlap(query_words, location_words), location.confidence)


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
