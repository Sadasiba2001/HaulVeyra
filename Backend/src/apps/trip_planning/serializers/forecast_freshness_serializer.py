from rest_framework import serializers


class ForecastFreshnessSerializer(serializers.Serializer):
    oldest_retrieved_at = serializers.DateTimeField()
    newest_retrieved_at = serializers.DateTimeField()
