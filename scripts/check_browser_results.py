"""Compare DataScope's browser pipeline against pandas and scikit-learn on both shipped samples."""
import json
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
BROWSER = """
import {readFileSync} from 'node:fs';
import {analyze} from './frontend/src/engine/analyze.ts';
const path = process.argv[1];
const {overview, statistics, correlation, pca} =
    analyze(readFileSync(path, 'utf8'), path, 0.05);
console.log(JSON.stringify({overview, statistics, correlation, pca}));
"""


def compare(filename):
    path = ROOT / "datasets" / filename
    frame = pd.read_csv(path).drop(columns=["quality"], errors="ignore")
    result = json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", BROWSER, str(path)],
        cwd=ROOT,
    ))
    overview = result["overview"]
    if overview["duplicate_rows"] != frame.duplicated().sum() or overview["missing_values"] != 0:
        raise AssertionError("Unexpected duplicate or missing count")
    if result["correlation"]["columns"] != list(frame.columns):
        raise AssertionError("Unexpected column order or target leakage")
    stats = pd.DataFrame(result["statistics"]).set_index("column")
    target = frame.agg(["count", "mean", "std", "min", "median", "max"]).T
    np.testing.assert_allclose(stats.loc[frame.columns, target.columns], target, rtol=1e-10, atol=1e-10)
    corr_diff = np.array(result["correlation"]["values"]) - frame.corr().to_numpy()
    np.testing.assert_allclose(corr_diff, 0, atol=1e-10)

    data = StandardScaler().fit_transform(frame)
    pca = PCA(n_components=2, svd_solver="full")
    projected = pca.fit_transform(data)
    points = pd.DataFrame(result["pca"]["points"]).set_index("row").sort_index()
    np.testing.assert_array_equal(points.index, np.arange(1, len(frame) + 1))
    actual = points[["x", "y"]].to_numpy()
    # A PCA axis can have either sign. Align each entire axis once.
    projected *= np.where((projected * actual).sum(axis=0) < 0, -1, 1)
    np.testing.assert_allclose(actual, projected, atol=0.00005001, rtol=0)
    np.testing.assert_allclose(result["pca"]["explained_variance"],
                               pca.explained_variance_ratio_ * 100, atol=0.005001, rtol=0)
    # Different forest samplers produce different scores. Report agreement separately.
    model = IsolationForest(n_estimators=100, random_state=42, contamination=0.05)
    python_flags = model.fit_predict(data) == -1
    browser_flags = points["is_anomaly"].to_numpy()
    return {
        "rows": len(frame),
        "summary_values_checked": int(target.size),
        "unique_feature_pairs": frame.shape[1] * (frame.shape[1] - 1) // 2,
        "max_absolute_correlation_error": float(np.abs(corr_diff).max()),
        "pca_coordinates_checked": int(actual.size),
        "max_absolute_pca_error": float(np.abs(actual - projected).max()),
        "browser_flags": int(browser_flags.sum()),
        "sklearn_flags": int(python_flags.sum()),
        "shared_flags": int((python_flags & browser_flags).sum()),
    }


if __name__ == "__main__":
    print(json.dumps({name: compare(name) for name in ("server_metrics.csv", "winequality-red.csv")}, indent=2))
