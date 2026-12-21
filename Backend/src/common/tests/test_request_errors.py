from django.test import override_settings
from rest_framework import status

from src.common.tests.api_test_case import ApiTestCase


class RequestErrorTests(ApiTestCase):
    def test_unknown_url_returns_standard_error(self) -> None:
        response = self.client.get('/api/v1/unknown/')

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            response.json(),
            {'success': False, 'message': 'Not found.', 'errors': {'code': 'not_found'}},
        )
        self.assertTrue(response.has_header('X-Request-ID'))

    @override_settings(DATA_UPLOAD_MAX_MEMORY_SIZE=100)
    def test_rejects_oversized_bodies(self) -> None:
        for path in ('trips/plan/', 'routing/routes/', 'weather/timeline/'):
            with self.subTest(path=path):
                response = self.client.post(
                    f'/api/v1/{path}', {'padding': 'x' * 200}, content_type='application/json'
                )
                self.assertEqual(
                    response.status_code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
                )
                self.assertEqual(response.json()['errors'], {'code': 'request_too_large'})
