from collections.abc import Mapping, Sequence
from typing import Any

from rest_framework import status
from rest_framework.response import Response

type ResponseContent = Mapping[str, Any] | Sequence[Any] | None


def success_response(
    data: ResponseContent = None,
    message: str = 'Operation completed successfully',
    status_code: int = status.HTTP_200_OK,
) -> Response:
    if status_code == status.HTTP_204_NO_CONTENT:
        return Response(status=status_code)

    return Response(
        {'success': True, 'message': message, 'data': data},
        status=status_code,
    )


def error_response(
    errors: ResponseContent = None,
    message: str = 'Operation failed',
    status_code: int = status.HTTP_400_BAD_REQUEST,
) -> Response:
    return Response(
        {
            'success': False,
            'message': message,
            'errors': {} if errors is None else errors,
        },
        status=status_code,
    )
