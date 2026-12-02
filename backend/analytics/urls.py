
from django.urls import path

from .views import (
    health_check,
    analyze_csv,
    analysis_history,
    clear_history,
)


urlpatterns = [

    path(
        "health/",
        health_check,
        name="health-check"
    ),

    path(
        "analyze/",
        analyze_csv,
        name="analyze-csv"
    ),

    path(
        "history/",
        analysis_history,
        name="analysis-history"
    ),

    path(
        "history/clear/",
        clear_history,
        name="clear-history"
    ),

]
