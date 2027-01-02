import csv
import io
import json
import math
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework.test import APITestCase

from .dataset import read_csv
from .ml_engine import analyze_dataset
from .models import AnalysisHistory


def make_csv(headers, rows, delimiter=","):
    source = io.StringIO(newline="")
    writer = csv.writer(source, delimiter=delimiter)
    writer.writerow(headers)
    writer.writerows(rows)
    return source.getvalue()


class AnalysisRegressionTests(APITestCase):
    def post(self, text):
        uploaded = SimpleUploadedFile("metrics.csv", text.encode("utf-8"), "text/csv")
        return self.client.post(reverse("analyze-csv"), {"file": uploaded}, format="multipart")

    def check_invalid(self, text, expected):
        response = self.post(text)
        self.assertEqual(response.status_code, 400)
        self.assertIn(expected, response.data["error"].lower())
        self.assertFalse(AnalysisHistory.objects.exists())

    def test_blank_duplicate_and_long_headers_fail_before_inference(self):
        for headers, expected in [
            (["a", "b", " "], "non-empty"),
            (["a", "b", "A "], "unique"),
            (["abc", "b", "ＡＢＣ"], "unique"),
            (["a", "b", "x" * 129], "128"),
            ([f"x{i}" for i in range(101)], "100"),
        ]:
            with self.subTest(headers=headers):
                self.check_invalid(make_csv(headers, []), expected)

    def test_bad_records_and_oversized_fields_fail_before_inference(self):
        for record, expected in [
            ("1,2,3", "width"),
            ("1", "width"),
            ('"u,2', "quoting"),
            ("x" * 131073 + ",2", "131,072"),
            ("1,\0", "nul"),
        ]:
            with self.subTest(reason=expected):
                self.check_invalid("a,b\n" + record, expected)

    def test_utf8_bom_pipe_tab_and_quoted_newlines(self):
        for delimiter in ("|", "\t"):
            with self.subTest(delimiter=delimiter):
                text = make_csv(
                    [" a ", "b", 'c,or,"d"'],
                    [(i, 2 * i, 'test\nx,"y"') for i in range(10)],
                    delimiter=delimiter,
                )
                response = self.post("\ufeff\n" + text)
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual(response.data["overview"]["columns"], ["a", "b", 'c,or,"d"'])
                self.assertEqual(response.data["overview"]["total_rows"], 10)
                exported = list(csv.reader(io.StringIO(response.data["export_csv"], newline="")))
                self.assertEqual(exported[2][2], 'test\nx,"y"')

    def test_label_aliases_are_excluded_from_analysis_and_export(self):
        columns = ["a", "b", " QuALity", " ＣＬＡＳＳ ", " IS_Anomaly ", "Ds_Anomaly", "ds_anomaly_SCORE"]
        rows = [[i, i * i] + [i % 2] * 5 for i in range(10)]
        source = read_csv(make_csv(columns, rows))
        result = analyze_dataset(source)
        self.assertEqual(result["overview"]["columns"], ["a", "b"])
        self.assertEqual(result["overview"]["numeric_features"], ["a", "b"])
        self.assertEqual(len(source.columns), 7)
        self.assertEqual(
            next(csv.reader(io.StringIO(result["export_csv"]))),
            ["a", "b", "ds_anomaly", "ds_anomaly_score"],
        )

    def test_infinite_and_missing_values_are_counted_before_imputation(self):
        values = ["Inf", "-Infinity", " NaN ", "", "n/A", "1", "2", "3", "4", "5"]
        rows = [[i, v, "abc", None] for i, v in enumerate(values)]
        response = self.post(make_csv(["a", "b", "text", "empty"], rows))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["overview"]["missing_values"], 15)
        self.assertEqual(response.data["missing_values"]["b"], 5)
        self.assertEqual(response.data["statistics"][1]["median"], 3)
        self.assertEqual(response.data["statistics"][1]["mean"], 3)
        self.assertAlmostEqual(response.data["statistics"][1]["std"], math.sqrt(10 / 9))
        self.assertEqual(AnalysisHistory.objects.get().missing_values, 15)
        json.dumps(response.data, allow_nan=False)

    def test_numeric_overflow_is_rejected(self):
        self.check_invalid(make_csv(["a", "b"], [[i, "1e500"] for i in range(10)]), "rescale")

    def test_valid_extreme_units_keep_finite_statistics_and_projection(self):
        rows = [(i * 1e180, i * 1e-180) for i in range(1, 11)]
        result = analyze_dataset(read_csv(make_csv(["large", "tiny"], rows)))
        self.assertEqual(result["correlation"]["values"][1][0], 1.0)
        self.assertAlmostEqual(result["statistics"][0]["mean"] / 1e180, 5.5)
        self.assertAlmostEqual(result["statistics"][1]["mean"] / 1e-180, 5.5)
        json.dumps(result, allow_nan=False)

    def test_export_sanitizes_headers_and_cells_without_rewriting_numbers(self):
        samples = ["=1+1", " @name", "+formula", "-formula", "\u200b=1", "＝1", "\tdata", "\rdata"]
        rows = [[i, f"-{i}.5e+2", value] for i, value in enumerate(samples + ["plain", "001"])]
        response = self.post(make_csv(["a", "b", "+heading"], rows))
        self.assertEqual(response.status_code, 200, response.data)
        exported = list(csv.reader(io.StringIO(response.data["export_csv"], newline="")))
        self.assertEqual(exported[0][2], "'+heading")
        self.assertEqual([row[2] for row in exported[1:9]], ["'" + text for text in samples])
        self.assertEqual(exported[-1][2], "001")
        self.assertEqual(exported[2][1], "-1.5e+2")
        self.assertEqual(response.data["overview"]["columns"][2], "+heading")

    def test_repository_wine_data_matches_reference_statistics(self):
        path = Path(__file__).resolve().parents[2] / "datasets" / "winequality-red.csv"
        result = analyze_dataset(read_csv(path.read_text(encoding="utf-8-sig")))
        overview = result["overview"]
        self.assertEqual(overview["total_rows"], 1599)
        self.assertEqual(overview["numeric_columns"], 11)
        self.assertEqual(overview["duplicate_rows"], 240)
        self.assertNotIn("quality", overview["columns"])
        self.assertAlmostEqual(result["statistics"][0]["mean"], 8.31963727329581)
        self.assertAlmostEqual(result["statistics"][0]["std"], 1.7410963181276955)
        ph = result["correlation"]["columns"].index("pH")
        self.assertAlmostEqual(result["correlation"]["values"][0][ph], -0.683)
