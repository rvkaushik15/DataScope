
from django.db import models


class AnalysisHistory(models.Model):

    filename = models.CharField(max_length=255)

    total_rows = models.PositiveIntegerField()

    total_columns = models.PositiveIntegerField()

    numeric_columns = models.PositiveIntegerField()

    missing_values = models.PositiveIntegerField(default=0)

    total_anomalies = models.PositiveIntegerField(default=0)

    anomaly_rate = models.FloatField(default=0)

    contamination = models.FloatField(default=0.05)

    pca_variance = models.FloatField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "Analysis histories"

    def __str__(self):
        return f"{self.filename} - {self.created_at}"
