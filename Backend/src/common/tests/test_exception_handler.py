import json
from typing import Any
from unittest.mock import patch

from django.core.exceptions import BadRequest, SuspiciousOperation
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from django.test import SimpleTestCase, override_settings
from rest_framework import exceptions, serializers, status
from rest_framework.authentication import BasicAuthentication
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView

from src.common.exceptions import (
    ApplicationError,
    ExternalServiceError,
    ExternalServiceTimeoutError,
    ExternalServiceUnavailableError,
    InvalidInputError,
    ResourceConflictError,
    ResourceNotFoundError,
)

HANDLER_LOGGER = 'src.common.exceptions.exception_handler'
SENSITIVE_TEXT = 'api_key=secret-value C:/internal/path.py'


class StopSerializer(serializers.Serializer):
    city = serializers.CharField()


class TripSerializer(serializers.Serializer):
    load_weight = serializers.IntegerField(min_value=1)
    stops = StopSerializer(many=True)


class TripView(APIView):
    def post(self, request: Request) -> Response:
        TripSerializer(data=request.data).is_valid(raise_exception=True)
        return Response()


class ProtectedView(APIView):
    authentication_classes = [BasicAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response()


class RejectingThrottle(BaseThrottle):
    def allow_request(self, request: Request, view: APIView) -> bool:
        return False

    def wait(self) -> float:
        return 30


class ThrottledView(APIView):
    throttle_classes = [RejectingThrottle]

    def get(self, request: Request) -> Response:
        return Response()


class RouteNotFoundError(ResourceNotFoundError):
    default_message = 'No route is available'
    default_code = 'route_not_found'


class ApiExceptionHandlerTests(SimpleTestCase):
    def setUp(self) -> None:
        self.factory = APIRequestFactory()

    def raise_in_view(self, exception: Exception) -> Response:
        class RaisingView(APIView):
            def get(self, request: Request) -> Response:
                raise exception

        return RaisingView.as_view()(self.factory.get('/')).render()

    def post_trip(self, body: Any, **request_options: Any) -> Response:
        return TripView.as_view()(self.factory.post('/', body, **request_options)).render()

    def assert_error(self, response: Response, status_code: int) -> dict[str, Any]:
        self.assertEqual(response.status_code, status_code)
        self.assertEqual(response['Content-Type'], 'application/json')
        body = json.loads(response.content)
        self.assertEqual(set(body), {'success', 'message', 'errors'})
        self.assertIs(body['success'], False)
        self.assertTrue(body['message'])
        return body

    def test_maps_application_errors_to_status_codes(self) -> None:
        expected_status_codes = {
            ApplicationError: status.HTTP_500_INTERNAL_SERVER_ERROR,
            InvalidInputError: status.HTTP_400_BAD_REQUEST,
            ResourceNotFoundError: status.HTTP_404_NOT_FOUND,
            ResourceConflictError: status.HTTP_409_CONFLICT,
            ExternalServiceError: status.HTTP_502_BAD_GATEWAY,
            ExternalServiceUnavailableError: status.HTTP_503_SERVICE_UNAVAILABLE,
            ExternalServiceTimeoutError: status.HTTP_504_GATEWAY_TIMEOUT,
        }

        for error_type, status_code in expected_status_codes.items():
            with self.subTest(error_type=error_type.__name__):
                body = self.assert_error(self.raise_in_view(error_type()), status_code)
                self.assertEqual(body['message'], error_type.default_message)
                self.assertEqual(body['errors'], {'code': error_type.default_code})

    def test_uses_custom_application_error_message_and_code(self) -> None:
        response = self.raise_in_view(InvalidInputError('Departure is in the past', 'past_date'))

        body = self.assert_error(response, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(body['message'], 'Departure is in the past')
        self.assertEqual(body['errors'], {'code': 'past_date'})

    def test_application_error_subclass_inherits_status_code(self) -> None:
        body = self.assert_error(
            self.raise_in_view(RouteNotFoundError()), status.HTTP_404_NOT_FOUND
        )
        self.assertEqual(body['errors'], {'code': 'route_not_found'})

    def test_external_service_error_hides_its_cause(self) -> None:
        error = ExternalServiceError()
        error.__cause__ = RuntimeError(SENSITIVE_TEXT)

        response = self.raise_in_view(error)

        self.assert_error(response, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn(b'secret-value', response.content)

    def test_preserves_nested_validation_errors(self) -> None:
        response = self.post_trip(
            {'load_weight': 0, 'stops': [{'city': 'Chicago'}, {}]}, format='json'
        )

        body = self.assert_error(response, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(body['message'], 'Validation failed')
        self.assertEqual(
            body['errors']['load_weight'],
            ['Ensure this value is greater than or equal to 1.'],
        )
        self.assertEqual(
            body['errors']['stops']['1'], {'city': ['This field is required.']}
        )

    def test_handles_malformed_json(self) -> None:
        response = self.post_trip('{"load_weight":', content_type='application/json')

        body = self.assert_error(response, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(body['errors'], {'code': 'parse_error'})

    def test_handles_unsupported_media_type(self) -> None:
        response = self.post_trip('load_weight=1', content_type='text/plain')

        body = self.assert_error(response, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        self.assertEqual(body['errors'], {'code': 'unsupported_media_type'})

    def test_handles_unsupported_method(self) -> None:
        response = TripView.as_view()(self.factory.get('/')).render()

        body = self.assert_error(response, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(body['errors'], {'code': 'method_not_allowed'})
        self.assertIn('POST', response['Allow'])

    def test_handles_throttling(self) -> None:
        response = ThrottledView.as_view()(self.factory.get('/')).render()

        body = self.assert_error(response, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(body['errors'], {'code': 'throttled'})
        self.assertEqual(response['Retry-After'], '30')

    def test_handles_missing_authentication(self) -> None:
        response = ProtectedView.as_view()(self.factory.get('/')).render()

        body = self.assert_error(response, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(body['errors'], {'code': 'not_authenticated'})
        self.assertIn('Basic', response['WWW-Authenticate'])

    def test_handles_framework_permission_error(self) -> None:
        response = self.raise_in_view(exceptions.PermissionDenied())

        body = self.assert_error(response, status.HTTP_403_FORBIDDEN)
        self.assertEqual(body['errors'], {'code': 'permission_denied'})

    def test_hides_django_exception_messages(self) -> None:
        expected_status_codes = {
            Http404: status.HTTP_404_NOT_FOUND,
            DjangoPermissionDenied: status.HTTP_403_FORBIDDEN,
            BadRequest: status.HTTP_400_BAD_REQUEST,
            SuspiciousOperation: status.HTTP_400_BAD_REQUEST,
        }

        for exception_type, status_code in expected_status_codes.items():
            with self.subTest(exception_type=exception_type.__name__):
                response = self.raise_in_view(exception_type(SENSITIVE_TEXT))
                self.assert_error(response, status_code)
                self.assertNotIn(b'secret-value', response.content)

    def test_logs_and_hides_unexpected_exceptions(self) -> None:
        for debug in (True, False):
            with self.subTest(debug=debug), override_settings(DEBUG=debug):
                with self.assertLogs(HANDLER_LOGGER, 'ERROR') as logs:
                    response = self.raise_in_view(RuntimeError(SENSITIVE_TEXT))

                body = self.assert_error(response, status.HTTP_500_INTERNAL_SERVER_ERROR)
                self.assertEqual(body['errors'], {'code': 'internal_server_error'})
                for text in (b'secret-value', b'internal/path', b'RuntimeError', b'Traceback'):
                    self.assertNotIn(text, response.content)
                self.assertIn('RaisingView', logs.output[0])
                self.assertIn('Traceback', logs.output[0])

    def test_hides_framework_server_error_details(self) -> None:
        with self.assertLogs(HANDLER_LOGGER, 'ERROR'):
            response = self.raise_in_view(exceptions.APIException(SENSITIVE_TEXT))

        self.assert_error(response, status.HTTP_500_INTERNAL_SERVER_ERROR)
        self.assertNotIn(b'secret-value', response.content)

    @patch(f'{HANDLER_LOGGER}.set_rollback')
    def test_rolls_back_transaction_for_handled_exceptions(self, set_rollback: Any) -> None:
        self.raise_in_view(InvalidInputError())
        set_rollback.assert_called_once()

        set_rollback.reset_mock()
        with self.assertLogs(HANDLER_LOGGER, 'ERROR'):
            self.raise_in_view(RuntimeError())
        set_rollback.assert_called_once()
