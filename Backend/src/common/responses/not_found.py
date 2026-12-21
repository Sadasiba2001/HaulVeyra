from django.http import HttpRequest, JsonResponse
from rest_framework import status


def not_found_view(request: HttpRequest, exception: Exception) -> JsonResponse:
    return JsonResponse(
        {'success': False, 'message': 'Not found.', 'errors': {'code': 'not_found'}},
        status=status.HTTP_404_NOT_FOUND,
    )
