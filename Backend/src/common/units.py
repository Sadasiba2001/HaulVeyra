KILOGRAMS_PER_POUND = 0.45359237
METERS_PER_FOOT = 0.3048
METERS_PER_MILE = 1609.344
KILOGRAMS_PER_METRIC_TON = 1000


def pounds_to_kilograms(pounds: float) -> float:
    return pounds * KILOGRAMS_PER_POUND


def pounds_to_metric_tons(pounds: float) -> float:
    return pounds_to_kilograms(pounds) / KILOGRAMS_PER_METRIC_TON


def feet_to_meters(feet: float) -> float:
    return feet * METERS_PER_FOOT


def meters_to_miles(meters: float) -> float:
    return meters / METERS_PER_MILE
