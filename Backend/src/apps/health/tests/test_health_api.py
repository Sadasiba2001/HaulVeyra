from unittest.mock import patch

from django.test import SimpleTestCase
from django.urls import reverse
from rest_framework import status


class HealthApiTests(SimpleTestCase):
    def test_returns_healthy_status(self) -> None:
        with patch('httpx.Client.send') as send:
            response = self.client.get('/api/v1/health/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json(),
            {
                'success': True,
                'message': 'Service is healthy',
                'data': {'status': 'healthy', 'service': 'HaulVeyra'},
            },
        )
        self.assertIn('X-Request-ID', response)
        send.assert_not_called()

    def test_url_name_resolves_to_versioned_path(self) -> None:
        self.assertEqual(reverse('health:health'), '/api/v1/health/')

    def test_rejects_unsupported_method(self) -> None:
        response = self.client.post('/api/v1/health/')

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertIs(response.json()['success'], False)
