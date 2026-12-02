
from django.contrib import admin

from .models import AnalysisHistory


@admin.register(AnalysisHistory)
class AnalysisHistoryAdmin(admin.ModelAdmin):

    list_display = (
        "filename",
        "total_rows",
        "numeric_columns",
        "total_anomalies",
        "anomaly_rate",
        "created_at",
    )

    search_fields = ("filename",)

    list_filter = ("created_at",)

    ordering = ("-created_at",)
