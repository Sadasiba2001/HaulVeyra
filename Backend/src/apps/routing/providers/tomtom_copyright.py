import logging

from django.core.cache.backends.base import BaseCache

from src.common.attribution import Attribution
from src.common.clients import HttpClient
from src.common.exceptions import ApplicationError

TOMTOM_WEBSITE = 'https://www.tomtom.com/'
DEFAULT_CAPTION = '© TomTom'
CACHE_KEY = 'tomtom-copyright-caption'
CACHE_TTL_SECONDS = 86_400
FAILURE_CACHE_TTL_SECONDS = 300

logger = logging.getLogger(__name__)


class TomTomCopyright:
    def __init__(
        self, http_client: HttpClient, caption_url: str, api_key: str, cache: BaseCache
    ) -> None:
        self._http_client = http_client
        self._caption_url = caption_url
        self._api_key = api_key
        self._cache = cache

    def get_attribution(self) -> Attribution:
        caption = self._cache.get(CACHE_KEY)
        if caption is None:
            caption, ttl_seconds = self._load_caption()
            self._cache.set(CACHE_KEY, caption, ttl_seconds)
        return Attribution(caption, TOMTOM_WEBSITE)

    def _load_caption(self) -> tuple[str, int]:
        try:
            payload = self._http_client.get_json(self._caption_url, params={'key': self._api_key})
        except ApplicationError as error:
            logger.warning('TomTom copyright caption unavailable reason=%s', error.code)
            return DEFAULT_CAPTION, FAILURE_CACHE_TTL_SECONDS
        caption = payload.get('copyrightsCaption') if isinstance(payload, dict) else None
        if not isinstance(caption, str) or not caption.strip():
            logger.warning('TomTom copyright caption is missing')
            return DEFAULT_CAPTION, FAILURE_CACHE_TTL_SECONDS
        return caption.strip(), CACHE_TTL_SECONDS
