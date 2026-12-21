import re

from src.apps.geocoding.entities import LocationType

NAME_PATTERNS = (
    (re.compile(r'\b(airport|aerodrome|airfield)\b', re.IGNORECASE), LocationType.AIRPORT),
    (
        re.compile(r'\b(railway|rail|train|metro|bus) (station|stand|terminal)\b', re.IGNORECASE),
        LocationType.STATION,
    ),
    (
        re.compile(
            r'\b(industrial|warehouse|logistics|freight|godown|distribution cent(er|re))\b',
            re.IGNORECASE,
        ),
        LocationType.INDUSTRIAL,
    ),
)


def infer_place_type(name: str | None) -> LocationType:
    return next(
        (place_type for pattern, place_type in NAME_PATTERNS if name and pattern.search(name)),
        LocationType.PLACE,
    )
