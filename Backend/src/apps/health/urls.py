from django.urls import path

from src.apps.health.controllers.health_controller import HealthController

app_name = 'health'

urlpatterns = [
    path('', HealthController.as_view(), name='health'),
]
