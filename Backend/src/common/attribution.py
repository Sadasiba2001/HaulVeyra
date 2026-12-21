from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Attribution:
    text: str
    url: str


OPENSTREETMAP_ATTRIBUTION = Attribution(
    '© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'
)
