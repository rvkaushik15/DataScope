
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report,
    roc_auc_score,
    average_precision_score,
)


# ==========================================
# Project configuration
# ==========================================

ROOT_DIR = Path(__file__).resolve().parent.parent

sys.path.insert(0, str(ROOT_DIR / "backend"))

from analytics.ml_engine import analyze_dataset


DATASET_PATH = (
    ROOT_DIR / "datasets" / "server_metrics_labelled.csv"
)

REPORT_PATH = (
    ROOT_DIR / "docs" / "evaluation_results.json"
)

RANDOM_STATE = 42
CONTAMINATION = 0.05
TEST_SIZE = 0.30
TARGET_COLUMN = "is_anomaly"


# ==========================================
# Calculate evaluation metrics
# ==========================================

def calculate_metrics(y_true, y_pred, scores=None):

    tn, fp, fn, tp = confusion_matrix(
        y_true,
        y_pred,
        labels=[0, 1]
    ).ravel()

    metrics = {
        "accuracy": float(
            accuracy_score(y_true, y_pred)
        ),

        "precision": float(
            precision_score(
                y_true, y_pred, zero_division=0
            )
        ),

        "recall": float(
            recall_score(
                y_true, y_pred, zero_division=0
            )
        ),

        "f1_score": float(
            f1_score(
                y_true, y_pred, zero_division=0
            )
        ),

        "false_positive_rate": (
            float(fp / (fp + tn))
            if fp + tn > 0
            else 0.0
        ),

        "confusion_matrix": {
            "true_negative": int(tn),
            "false_positive": int(fp),
            "false_negative": int(fn),
            "true_positive": int(tp),
        }
    }

    if scores is not None:

        metrics["roc_auc"] = float(
            roc_auc_score(y_true, scores)
        )

        metrics["average_precision"] = float(
            average_precision_score(y_true, scores)
        )

    return metrics


# ==========================================
# Display evaluation results
# ==========================================

def print_metrics(title, metrics):

    print("\n" + "=" * 60)
    print(title)
    print("=" * 60)

    for key, value in metrics.items():

        if key != "confusion_matrix":

            label = key.replace("_", " ").title()

            print(f"{label:<25}: {value:.4f}")

    matrix = metrics["confusion_matrix"]

    print("\nConfusion matrix:")
    print("                  Predicted")
    print("                  Normal   Anomaly")

    print(
        f"Actual Normal     "
        f"{matrix['true_negative']:>6}   "
        f"{matrix['false_positive']:>7}"
    )

    print(
        f"Actual Anomaly    "
        f"{matrix['false_negative']:>6}   "
        f"{matrix['true_positive']:>7}"
    )


# ==========================================
# Main evaluation workflow
# ==========================================

def main():

    if not DATASET_PATH.exists():

        raise FileNotFoundError(
            f"Dataset not found: {DATASET_PATH}\n"
            "Run python scripts/generate_dataset.py first."
        )

    df = pd.read_csv(DATASET_PATH)

    if TARGET_COLUMN not in df.columns:

        raise ValueError(
            f"Missing target column: {TARGET_COLUMN}"
        )

    labels = pd.to_numeric(
        df[TARGET_COLUMN],
        errors="raise"
    )

    if set(labels.unique()) != {0, 1}:

        raise ValueError(
            "Dataset must contain both binary labels: 0 and 1."
        )

    y = labels.astype(int)

    X = df.drop(
        columns=[TARGET_COLUMN]
    ).select_dtypes(
        include=np.number
    )

    X = X.replace(
        [np.inf, -np.inf],
        np.nan
    )

    if X.shape[1] < 2:

        raise ValueError(
            "At least two numerical features are required."
        )

    print("=" * 60)
    print("DATASCOPE - MODEL EVALUATION")
    print("=" * 60)

    print(f"\nDataset: {DATASET_PATH.name}")
    print(f"Total observations: {len(df)}")
    print(f"Numerical features: {X.shape[1]}")
    print(f"Normal observations: {(y == 0).sum()}")
    print(f"Actual anomalies: {(y == 1).sum()}")
    print(f"Contamination: {CONTAMINATION}")
    print(f"Random seed: {RANDOM_STATE}")

    print("\nFeatures:")

    for column in X.columns:

        print(f" - {column}")


    # ======================================
    # 1. In-sample evaluation
    # ======================================

    results = analyze_dataset(
        X,
        contamination=CONTAMINATION
    )

    points = sorted(
        results["pca"]["points"],
        key=lambda point: point["row"]
    )

    in_sample_predictions = np.array([
        int(point["is_anomaly"])
        for point in points
    ])

    in_sample_scores = np.array([
        point["score"]
        for point in points
    ])

    in_sample_metrics = calculate_metrics(
        y,
        in_sample_predictions,
        in_sample_scores
    )

    print_metrics(
        "1. IN-SAMPLE EVALUATION",
        in_sample_metrics
    )


    # ======================================
    # 2. Train-test split
    # ======================================

    X_train, X_test, y_train, y_test = (
        train_test_split(
            X,
            y,
            test_size=TEST_SIZE,
            random_state=RANDOM_STATE,
            stratify=y,
        )
    )

    print("\nDataset split:")

    print(f"Training rows: {len(X_train)}")
    print(f"Testing rows: {len(X_test)}")
    print(f"Training anomalies: {(y_train == 1).sum()}")
    print(f"Testing anomalies: {(y_test == 1).sum()}")


    # ======================================
    # 3. Create ML pipeline
    # ======================================

    model = Pipeline([
        (
            "imputer",
            SimpleImputer(strategy="median")
        ),
        (
            "scaler",
            StandardScaler()
        ),
        (
            "isolation_forest",
            IsolationForest(
                n_estimators=100,
                contamination=CONTAMINATION,
                random_state=RANDOM_STATE,
                n_jobs=1,
            )
        ),
    ])


    # Train exclusively on training data

    model.fit(X_train)


    # Predict unseen observations

    raw_predictions = model.predict(X_test)

    test_predictions = (
        raw_predictions == -1
    ).astype(int)

    test_scores = -model.score_samples(X_test)

    held_out_metrics = calculate_metrics(
        y_test,
        test_predictions,
        test_scores
    )

    print_metrics(
        "2. HELD-OUT EVALUATION",
        held_out_metrics
    )

    print("\nClassification report:")

    print(
        classification_report(
            y_test,
            test_predictions,
            labels=[0, 1],
            target_names=["Normal", "Anomaly"],
            zero_division=0,
            digits=4,
        )
    )


    # ======================================
    # 4. Baseline comparison
    # ======================================

    baseline_predictions = np.zeros(
        len(y_test),
        dtype=int
    )

    baseline_metrics = calculate_metrics(
        y_test,
        baseline_predictions
    )

    print_metrics(
        "3. ALL-NORMAL BASELINE",
        baseline_metrics
    )


    # ======================================
    # 5. Generate evaluation report
    # ======================================

    report = {
        "project": "DataScope",

        "dataset": DATASET_PATH.name,

        "dataset_type": "synthetic",

        "total_observations": len(df),

        "features": X.columns.tolist(),

        "random_state": RANDOM_STATE,

        "contamination": CONTAMINATION,

        "training_rows": len(X_train),

        "testing_rows": len(X_test),

        "training_anomalies": int(
            (y_train == 1).sum()
        ),

        "testing_anomalies": int(
            (y_test == 1).sum()
        ),

        "model": "Isolation Forest",

        "in_sample_evaluation":
            in_sample_metrics,

        "held_out_evaluation":
            held_out_metrics,

        "all_normal_baseline":
            baseline_metrics,

        "pca_explained_variance_percent":
            results["pca"]["total_explained_variance"],

        "limitations": [
            "Synthetic dataset with injected anomalies.",
            "In-sample evaluation is not independent.",
            "Held-out data comes from the same synthetic distribution.",
            "Contamination uses the known synthetic design.",
            "In-sample ranking metrics use rounded engine scores.",
            "Results do not establish real-world detection accuracy."
        ]
    }

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    REPORT_PATH.write_text(
        json.dumps(report, indent=4),
        encoding="utf-8"
    )

    print("\n" + "=" * 60)
    print("EVALUATION COMPLETED")
    print(f"Report saved to: {REPORT_PATH}")
    print("=" * 60)


if __name__ == "__main__":
    main()
