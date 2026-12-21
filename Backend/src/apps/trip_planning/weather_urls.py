from django.urls import path

from src.apps.trip_planning.controllers.weather_timeline_controller import (
    WeatherTimelineController,
)

app_name = 'weather'

urlpatterns = [
    path('timeline/', WeatherTimelineController.as_view(), name='timeline'),
]
