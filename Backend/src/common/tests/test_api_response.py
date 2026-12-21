import json
from typing import Any

from django.test import SimpleTestCase
from rest_framework import serializers, status
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from src.common.responses import error_response, success_response


class StopSerializer(serializers.Serializer):
    city = serializers.CharField()


class TripSerializer(serializers.Serializer):
    load_weight = serializers.IntegerField(min_value=1)
    stops = StopSerializer(many=True)


def render_response(response: Response) -> bytes:
    response.accepted_renderer = JSONRenderer()
    response.accepted_media_type = JSONRenderer.media_type
    response.renderer_context = {}
    return response.render().content


def render_json(response: Response) -> Any:
    return json.loads(render_response(response))


class SuccessResponseTests(SimpleTestCase):
    def test_uses_default_message_and_status(self) -> None:
        response = success_response()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            render_json(response),
            {'success': True, 'message': 'Operation completed successfully', 'data': None},
        )

    def test_accepts_custom_message_and_status(self) -> None:
        response = success_response({'id': 1}, 'Trip created', status.HTTP_201_CREATED)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            render_json(response),
            {'success': True, 'message': 'Trip created', 'data': {'id': 1}},
        )

    def test_preserves_supported_data_types(self) -> None:
        for data in ({'id': 1}, {}, [{'id': 1}, {'id': 2}], [], None):
            with self.subTest(data=data):
                self.assertEqual(render_json(success_response(data))['data'], data)

    def test_no_content_response_has_no_body(self) -> None:
        for data in (None, {'id': 1}):
            with self.subTest(data=data):
                response = success_response(data, status_code=status.HTTP_204_NO_CONTENT)

                self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
                self.assertEqual(render_response(response), b'')


class ErrorResponseTests(SimpleTestCase):
    def test_uses_default_message_and_status(self) -> None:
        response = error_response()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            render_json(response),
            {'success': False, 'message': 'Operation failed', 'errors': {}},
        )

    def test_accepts_custom_message_and_status(self) -> None:
        response = error_response(
            ['No route available'], 'Route not found', status.HTTP_404_NOT_FOUND
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            render_json(response),
            {'success': False, 'message': 'Route not found', 'errors': ['No route available']},
        )

    def test_preserves_serializer_validation_errors(self) -> None:
        serializer = TripSerializer(data={'load_weight': 0, 'stops': [{'city': 'Chicago'}, {}]})
        self.assertFalse(serializer.is_valid())

        errors = render_json(error_response(serializer.errors, 'Validation failed'))['errors']

        self.assertEqual(errors, json.loads(JSONRenderer().render(serializer.errors)))
        self.assertEqual(
            errors['load_weight'], ['Ensure this value is greater than or equal to 1.']
        )
        self.assertEqual(errors['stops']['1'], {'city': ['This field is required.']})
