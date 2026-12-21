from django.urls import path

from src.apps.routing.controllers.route_controller import RouteController

app_name = 'routing'

urlpatterns = [
    path('routes/', RouteController.as_view(), name='routes'),
]
