
from rest_framework import serializers

from .models import AnalysisHistory


class AnalysisHistorySerializer(serializers.ModelSerializer):

    class Meta:

        model = AnalysisHistory

        fields = [
            "id",
            "filename",
            "total_rows",
            "total_columns",
            "numeric_columns",
            "missing_values",
            "total_anomalies",
            "anomaly_rate",
            "contamination",
            "pca_variance",
            "created_at",
        ]
