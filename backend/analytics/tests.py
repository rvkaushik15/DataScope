
import csv
import io
import math

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse

from rest_framework import status
from rest_framework.test import APITestCase

from .models import AnalysisHistory


# ==========================================
# Test dataset generator
# ==========================================

def generate_test_csv(
    rows=40,
    filename="test_metrics.csv",
    include_missing=False,
    include_labels=False,
    delimiter=",",
):
    buffer = io.StringIO()

    writer = csv.writer(
        buffer,
        delimiter=delimiter
    )

    headers = [
        "cpu_usage",
        "memory_usage",
        "response_time",
    ]

    if include_labels:
        headers.append("is_anomaly")

    writer.writerow(headers)

    for i in range(rows):

        cpu = 30 + (i % 15)
        memory = 45 + (i % 12)
        response = 100 + (i % 20) * 3

        is_anomaly = 0

        # Generate unusual observations
        if i == rows - 1:
            cpu = 99
            memory = 98
            response = 2000
            is_anomaly = 1

        # Generate a missing value
        if include_missing and i == 5:
            memory = ""

        record = [
            cpu,
            memory,
            response,
        ]

        if include_labels:
            record.append(is_anomaly)

        writer.writerow(record)

    return SimpleUploadedFile(
        filename,
        buffer.getvalue().encode("utf-8"),
        content_type="text/csv",
    )


# ==========================================
# DataScope API test suite
# ==========================================

class DataScopeAPITests(APITestCase):

    def setUp(self):

        self.health_url = reverse("health-check")

        self.analyze_url = reverse("analyze-csv")

        self.history_url = reverse("analysis-history")

        self.clear_history_url = reverse("clear-history")


    def upload_csv(
        self,
        file=None,
        contamination=0.05,
    ):

        if file is None:
            file = generate_test_csv()

        return self.client.post(
            self.analyze_url,
            {
                "file": file,
                "contamination": contamination,
            },
            format="multipart",
        )


    def assert_invalid_upload(self, response):

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data,
        )

        self.assertIn(
            "error",
            response.data
        )

        self.assertEqual(
            AnalysisHistory.objects.count(),
            0
        )


    # ======================================
    # 01 — Health check
    # ======================================

    def test_health_endpoint(self):

        response = self.client.get(
            self.health_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["status"],
            "success"
        )

        self.assertEqual(
            response.data["application"],
            "DataScope"
        )


    # ======================================
    # 02 — Valid CSV upload
    # ======================================

    def test_valid_csv_upload(self):

        response = self.upload_csv()

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.assertEqual(
            response.data["status"],
            "success"
        )

        overview = response.data["overview"]

        self.assertEqual(
            overview["total_rows"],
            40
        )

        self.assertEqual(
            overview["numeric_columns"],
            3
        )

        self.assertEqual(
            overview["total_columns"],
            3
        )

        self.assertEqual(
            AnalysisHistory.objects.count(),
            1
        )


    # ======================================
    # 03 — Anomaly detection consistency
    # ======================================

    def test_anomaly_detection_results(self):

        response = self.upload_csv()

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        summary = response.data["anomaly_summary"]

        self.assertGreater(
            summary["total_anomalies"],
            0
        )

        self.assertEqual(
            summary["total_anomalies"]
            + summary["total_normal"],
            40
        )

        self.assertAlmostEqual(
            summary["anomaly_rate"],
            summary["total_anomalies"] / 40 * 100,
            places=2
        )

        points = response.data["pca"]["points"]

        flagged = [
            point for point in points
            if point["is_anomaly"]
        ]

        self.assertEqual(
            len(flagged),
            summary["total_anomalies"]
        )


    # ======================================
    # 04 — PCA output
    # ======================================

    def test_pca_output(self):

        response = self.upload_csv()

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        pca = response.data["pca"]

        self.assertEqual(
            len(pca["points"]),
            40
        )

        self.assertEqual(
            len(pca["explained_variance"]),
            2
        )

        self.assertGreater(
            pca["total_explained_variance"],
            0
        )

        self.assertLessEqual(
            pca["total_explained_variance"],
            100.01
        )

        for point in pca["points"]:

            self.assertTrue(
                math.isfinite(point["x"])
            )

            self.assertTrue(
                math.isfinite(point["y"])
            )

            self.assertTrue(
                math.isfinite(point["score"])
            )


    # ======================================
    # 05 — Correlation and statistics
    # ======================================

    def test_statistical_analysis(self):

        response = self.upload_csv()

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        statistics = response.data["statistics"]

        correlation = response.data["correlation"]

        self.assertEqual(
            len(statistics),
            3
        )

        self.assertEqual(
            len(correlation["columns"]),
            3
        )

        self.assertEqual(
            len(correlation["values"]),
            3
        )

        for i, row in enumerate(
            correlation["values"]
        ):

            self.assertEqual(len(row), 3)

            self.assertAlmostEqual(
                row[i],
                1.0,
                places=4
            )

            for value in row:

                self.assertGreaterEqual(
                    value,
                    -1.0
                )

                self.assertLessEqual(
                    value,
                    1.0
                )


    # ======================================
    # 06 — Missing value handling
    # ======================================

    def test_missing_value_handling(self):

        file = generate_test_csv(
            include_missing=True
        )

        response = self.upload_csv(file=file)

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.assertEqual(
            response.data["overview"]["missing_values"],
            1
        )

        self.assertEqual(
            response.data["missing_values"]["memory_usage"],
            1
        )

        self.assertEqual(
            len(response.data["pca"]["points"]),
            40
        )


    # ======================================
    # 07 — CSV export
    # ======================================

    def test_csv_export(self):

        response = self.upload_csv()

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        exported_csv = response.data["export_csv"]

        reader = csv.DictReader(
            io.StringIO(exported_csv)
        )

        rows = list(reader)

        self.assertEqual(
            len(rows),
            40
        )

        self.assertIn(
            "ds_anomaly",
            reader.fieldnames
        )

        self.assertIn(
            "ds_anomaly_score",
            reader.fieldnames
        )

        self.assertIn(
            "cpu_usage",
            reader.fieldnames
        )


    # ======================================
    # 08 — Target column exclusion
    # ======================================

    def test_target_column_exclusion(self):

        file = generate_test_csv(
            include_labels=True
        )

        response = self.upload_csv(file=file)

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        features = response.data[
            "overview"
        ]["numeric_features"]

        self.assertNotIn(
            "is_anomaly",
            features
        )

        self.assertEqual(
            len(features),
            3
        )


    # ======================================
    # 09 — Semicolon-separated CSV
    # ======================================

    def test_semicolon_csv_upload(self):

        file = generate_test_csv(
            delimiter=";"
        )

        response = self.upload_csv(file=file)

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data,
        )

        self.assertEqual(
            response.data["overview"]["total_rows"],
            40
        )

        self.assertEqual(
            response.data["overview"]["numeric_columns"],
            3
        )


    # ======================================
    # 10 — Missing uploaded file
    # ======================================

    def test_missing_file(self):

        response = self.client.post(
            self.analyze_url,
            {"contamination": 0.05},
            format="multipart",
        )

        self.assert_invalid_upload(response)


    # ======================================
    # 11 — Invalid file extension
    # ======================================

    def test_invalid_file_extension(self):

        file = SimpleUploadedFile(
            "invalid.txt",
            b"This is not a CSV file.",
            content_type="text/plain",
        )

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 12 — File size limit
    # ======================================

    def test_oversized_file(self):

        file = SimpleUploadedFile(
            "large.csv",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="text/csv",
        )

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 13 — Invalid contamination values
    # ======================================

    def test_invalid_contamination(self):

        invalid_values = [
            -0.1,
            0,
            0.005,
            0.21,
            1,
            "invalid",
            "NaN",
        ]

        for value in invalid_values:

            with self.subTest(contamination=value):

                response = self.upload_csv(
                    contamination=value
                )

                self.assert_invalid_upload(response)


    # ======================================
    # 14 — Insufficient dataset rows
    # ======================================

    def test_insufficient_rows(self):

        file = generate_test_csv(rows=5)

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 15 — Dataset row limit
    # ======================================

    def test_excessive_rows(self):

        file = generate_test_csv(rows=10001)

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 16 — No usable numerical features
    # ======================================

    def test_non_numeric_dataset(self):

        content = (
            "name,category\n"
            + "sample,group\n" * 40
        )

        file = SimpleUploadedFile(
            "categorical.csv",
            content.encode("utf-8"),
            content_type="text/csv",
        )

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 17 — Invalid file encoding
    # ======================================

    def test_invalid_encoding(self):

        file = SimpleUploadedFile(
            "invalid_encoding.csv",
            b"column_a,column_b\n\xff,\xfe\n",
            content_type="text/csv",
        )

        response = self.upload_csv(file=file)

        self.assert_invalid_upload(response)


    # ======================================
    # 18 — Retrieve analysis history
    # ======================================

    def test_analysis_history(self):

        upload_response = self.upload_csv()

        self.assertEqual(
            upload_response.status_code,
            status.HTTP_200_OK,
            upload_response.data,
        )

        response = self.client.get(
            self.history_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["count"],
            1
        )

        record = response.data["history"][0]

        self.assertEqual(
            record["filename"],
            "test_metrics.csv"
        )

        self.assertEqual(
            record["total_rows"],
            40
        )

        self.assertEqual(
            record["id"],
            upload_response.data["analysis_id"]
        )


    # ======================================
    # 19 — Clear analysis history
    # ======================================

    def test_clear_analysis_history(self):

        upload_response = self.upload_csv()

        self.assertEqual(
            upload_response.status_code,
            status.HTTP_200_OK,
            upload_response.data,
        )

        self.assertEqual(
            AnalysisHistory.objects.count(),
            1
        )

        response = self.client.delete(
            self.clear_history_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            AnalysisHistory.objects.count(),
            0
        )

        history_response = self.client.get(
            self.history_url
        )

        self.assertEqual(
            history_response.data["count"],
            0
        )
