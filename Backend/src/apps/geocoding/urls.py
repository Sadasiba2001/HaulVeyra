from django.urls import path

from src.apps.geocoding.controllers.autocomplete_controller import AutocompleteController

app_name = 'geocoding'

urlpatterns = [
    path('autocomplete/', AutocompleteController.as_view(), name='autocomplete'),
]
