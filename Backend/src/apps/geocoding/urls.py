from django.urls import path

from src.apps.geocoding.controllers.autocomplete_controller import AutocompleteController
from src.apps.geocoding.controllers.reverse_geocoding_controller import (
    ReverseGeocodingController,
)

app_name = 'geocoding'

urlpatterns = [
    path('autocomplete/', AutocompleteController.as_view(), name='autocomplete'),
    path('reverse/', ReverseGeocodingController.as_view(), name='reverse'),
]
