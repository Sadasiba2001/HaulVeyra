from django.urls import path

from src.apps.trip_planning.controllers.trip_plan_controller import TripPlanController

app_name = 'trip_planning'

urlpatterns = [
    path('plan/', TripPlanController.as_view(), name='plan'),
]
