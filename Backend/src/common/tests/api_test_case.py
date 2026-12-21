from unittest.mock import patch

from django.test import SimpleTestCase

from src.common.throttling import ClientRateThrottle


class ApiTestCase(SimpleTestCase):
    def setUp(self) -> None:
        super().setUp()
        patcher = patch.object(ClientRateThrottle, 'allow_request', return_value=True)
        patcher.start()
        self.addCleanup(patcher.stop)
