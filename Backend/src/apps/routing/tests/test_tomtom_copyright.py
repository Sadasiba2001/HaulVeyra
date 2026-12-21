from unittest.mock import Mock

from django.core.cache.backends.locmem import LocMemCache
from django.test import SimpleTestCase

from src.apps.routing.providers.tomtom_copyright import TomTomCopyright
from src.common.clients import HttpClient
from src.common.exceptions import ExternalServiceError, ExternalServiceTimeoutError

URL = 'https://copyright.example.com/caption.json'


class TomTomCopyrightTests(SimpleTestCase):
    def setUp(self) -> None:
        self.http_client = Mock(spec=HttpClient)
        cache = LocMemCache(self.id(), {})
        self.addCleanup(cache.clear)
        self.copyright = TomTomCopyright(self.http_client, URL, 'test-key', cache)

    def test_uses_current_caption_and_requests_it_once(self) -> None:
        self.http_client.get_json.return_value = {'copyrightsCaption': '©TomTom, ©Partner'}

        attributions = [self.copyright.get_attribution() for _ in range(3)]

        self.assertEqual({item.text for item in attributions}, {'©TomTom, ©Partner'})
        self.http_client.get_json.assert_called_once_with(URL, params={'key': 'test-key'})

    def test_uses_default_caption_when_service_fails(self) -> None:
        for error in (ExternalServiceTimeoutError(), ExternalServiceError()):
            with self.subTest(error=error.code):
                self.http_client.get_json.side_effect = error
                self.assertEqual(self.copyright.get_attribution().text, '© TomTom')

    def test_uses_default_caption_for_malformed_payloads(self) -> None:
        for payload in (None, [], {}, {'copyrightsCaption': None}, {'copyrightsCaption': ' '}):
            with self.subTest(payload=payload):
                cache = LocMemCache(f'{self.id()}-{payload}', {})
                self.http_client.get_json.return_value = payload
                tomtom_copyright = TomTomCopyright(self.http_client, URL, 'test-key', cache)
                self.assertEqual(tomtom_copyright.get_attribution().text, '© TomTom')
