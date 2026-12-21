from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from config.cache_config import build_cache_config

REDIS_URL = 'redis://:hidden-value@localhost:6379/0'


class CacheConfigTests(SimpleTestCase):
    def test_uses_separate_local_caches_by_default(self) -> None:
        config = build_cache_config(None)

        self.assertEqual(set(config), {'default', 'throttling'})
        self.assertEqual(len({options['LOCATION'] for options in config.values()}), 2)

    def test_uses_redis_when_configured(self) -> None:
        with patch('config.cache_config.find_spec'):
            config = build_cache_config(REDIS_URL)

        self.assertTrue(all('RedisCache' in options['BACKEND'] for options in config.values()))
        self.assertEqual({options['KEY_PREFIX'] for options in config.values()}, set(config))

    def test_explains_missing_redis_package_without_exposing_url(self) -> None:
        with (
            patch('config.cache_config.find_spec', return_value=None),
            self.assertRaises(ImproperlyConfigured) as context,
        ):
            build_cache_config(REDIS_URL)

        self.assertNotIn('hidden-value', str(context.exception))
