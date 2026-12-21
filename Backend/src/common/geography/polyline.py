from collections.abc import Iterator

type Coordinate = tuple[float, float]


def decode_polyline(encoded: str, precision: int) -> tuple[Coordinate, ...]:
    scale = 10**precision
    deltas = iterate_deltas(encoded)
    latitude = longitude = 0
    coordinates = []
    for latitude_delta in deltas:
        latitude += latitude_delta
        longitude += next(deltas)
        coordinates.append((latitude / scale, longitude / scale))
    return tuple(coordinates)


def iterate_deltas(encoded: str) -> Iterator[int]:
    value = shift = 0
    for character in encoded:
        chunk = ord(character) - 63
        value |= (chunk & 0x1F) << shift
        shift += 5
        if chunk < 0x20:
            yield ~(value >> 1) if value & 1 else value >> 1
            value = shift = 0
